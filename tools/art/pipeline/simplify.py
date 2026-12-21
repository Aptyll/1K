"""Makes versions of a mesh with fewer triangles, and measures how far they stray."""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

from .gather import apply_modifier

SHARP_ANGLE = math.radians(35)
SAMPLES = 20000
BORDERS = "material borders"
#: How much harder it is to remove a vertex on a border between materials.
BORDER_CARE = 0.5
#: The nearest surface counts only if it faces about the same way (the cosine of 72 degrees).
SAME_WAY = 0.3


def triangle_count(obj: bpy.types.Object) -> int:
    return len(obj.data.polygons)


def diameter(obj: bpy.types.Object) -> float:
    """Of a sphere around the model, centred on the middle of its box."""
    points = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    middle = (points.min(0) + points.max(0)) / 2
    return float(2 * np.linalg.norm(points - middle, axis=1).max())


def _drop_small_parts(mesh: bmesh.types.BMesh, size: float, keep_materials: set[int]) -> None:
    seen: set[bmesh.types.BMVert] = set()
    small = []
    for start in mesh.verts:
        if start in seen:
            continue
        island, queue = [], [start]
        seen.add(start)
        while queue:
            vert = queue.pop()
            island.append(vert)
            for edge in vert.link_edges:
                other = edge.other_vert(vert)
                if other not in seen:
                    seen.add(other)
                    queue.append(other)
        box = [max(v.co[a] for v in island) - min(v.co[a] for v in island) for a in range(3)]
        if math.hypot(*box) < size and not any(f.material_index in keep_materials for v in island for f in v.link_faces):
            small += island
    if len(small) < len(mesh.verts):
        bmesh.ops.delete(mesh, geom=small, context="VERTS")


def _tree(obj: bpy.types.Object) -> BVHTree:
    """For finding the nearest surface. The mesh is made of triangles, so its faces keep their numbers."""
    mesh = obj.data
    return BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])


def _copy_normals(simple: bpy.types.Object, full: bpy.types.Object, surface: BVHTree) -> None:
    """Shades the simple mesh like the full one, which hides that it has large, uneven triangles."""
    source = full.data
    corner_count = len(source.loops)
    full_normals = np.empty(corner_count * 3, np.float32)
    source.corner_normals.foreach_get("vector", full_normals)
    full_normals = full_normals.reshape(-1, 3, 3)

    mesh = simple.data
    own = np.empty(len(mesh.loops) * 3, np.float32)
    mesh.corner_normals.foreach_get("vector", own)
    own = own.reshape(-1, 3)
    copied = own.copy()
    for face in mesh.polygons:
        for corner in face.loop_indices:
            # A little inside the triangle, so that an edge picks the side it belongs to.
            point = mesh.vertices[mesh.loops[corner].vertex_index].co.lerp(face.center, 0.1)
            place, normal, index, _ = surface.find_nearest(point)
            if normal.dot(face.normal) < SAME_WAY:
                continue
            a, b, c = (source.vertices[v].co for v in source.polygons[index].vertices)
            weights = barycentric_transform(place, a, b, c, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
            value = np.asarray(weights) @ full_normals[index]
            if np.isfinite(value).all() and value @ np.asarray(face.normal) > 0:
                copied[corner] = value

    # Corners that shared a normal still do, which keeps the file small and edges where they were.
    vertices = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get("vertex_index", vertices)
    keys = np.column_stack([vertices, np.rint(own * 1000).astype(np.int64)])
    _, group = np.unique(keys, axis=0, return_inverse=True)
    group = group.ravel()
    shared = np.stack([np.bincount(group, copied[:, axis]) for axis in range(3)], axis=1)[group]
    shared /= np.maximum(np.linalg.norm(shared, axis=1, keepdims=True), 1e-9)
    mesh.normals_split_custom_set(shared.tolist())


def _mark_borders(obj: bpy.types.Object) -> None:
    """Puts the vertices where two materials meet in a group, so that painted lines stay clean."""
    mesh = obj.data
    vertices = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get("vertex_index", vertices)
    materials = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get("material_index", materials)
    low = np.full(len(mesh.vertices), np.iinfo(np.int32).max)
    high = np.full(len(mesh.vertices), -1)
    np.minimum.at(low, vertices, np.repeat(materials, 3))
    np.maximum.at(high, vertices, np.repeat(materials, 3))
    obj.vertex_groups.new(name=BORDERS).add(np.flatnonzero(low < high).tolist(), 0.9, "REPLACE")  # At 1 they could not be removed at all.


def simplified(
    full: bpy.types.Object, name: str, triangles: int, smallest_part: float, keep_materials: set[int]
) -> tuple[bpy.types.Object, float]:
    """A copy with about this many triangles, without parts smaller than `smallest_part` metres.

    Also returns how far the two surfaces are apart, in metres, over all but the worst 1%.
    """
    copy = full.copy()
    copy.data = full.data.copy()
    copy.name = copy.data.name = name
    bpy.context.scene.collection.objects.link(copy)
    if copy.data.has_custom_normals:
        with bpy.context.temp_override(object=copy, active_object=copy):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()

    mesh = bmesh.new()
    mesh.from_mesh(copy.data)
    _drop_small_parts(mesh, smallest_part, keep_materials)
    mesh.to_mesh(copy.data)
    mesh.free()

    _mark_borders(copy)
    # Many separate parts can keep the first pass above its target.
    for _ in range(4):
        if triangle_count(copy) <= triangles * 1.02:
            break
        apply_modifier(
            copy,
            "DECIMATE",
            ratio=triangles / triangle_count(copy),
            use_collapse_triangulate=True,
            vertex_group=BORDERS,
            invert_vertex_group=True,
            vertex_group_factor=BORDER_CARE,
        )
    copy.vertex_groups.remove(copy.vertex_groups[BORDERS])
    # Collapsing can leave two faces on the same corners.
    copy.data.validate()
    copy.data.polygons.foreach_set("use_smooth", [True] * len(copy.data.polygons))
    copy.data.set_sharp_from_angle(angle=SHARP_ANGLE)

    surface = _tree(full)
    _copy_normals(copy, full, surface)
    apart = max(_percentile_distance(copy, surface), _percentile_distance(full, _tree(copy)))
    return copy, apart


def _percentile_distance(obj: bpy.types.Object, surface: BVHTree) -> float:
    return float(np.percentile([surface.find_nearest(point)[3] for point in _surface_points(obj)], 99))


def _surface_points(obj: bpy.types.Object) -> np.ndarray:
    """Points spread evenly over the surface."""
    mesh = obj.data
    points = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", points)
    corners = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get("vertex_index", corners)
    a, b, c = points.reshape(-1, 3)[corners.reshape(-1, 3)].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    random = np.random.default_rng(1)
    chosen = random.choice(len(area), SAMPLES, p=area / area.sum())
    u, v = random.random((2, SAMPLES, 1))
    outside = u + v > 1
    u, v = np.where(outside, 1 - u, u), np.where(outside, 1 - v, v)
    return a[chosen] + u * (b - a)[chosen] + v * (c - a)[chosen]
