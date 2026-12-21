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
BORDERS = "glow borders"
#: How much harder it is to remove a vertex on the edge of something that glows.
BORDER_CARE = 0.5
#: The nearest surface counts only if it faces about the same way (the cosine of 72 degrees).
SAME_WAY = 0.3
#: Where colours are compared in each triangle, as shares of its three corners.
SPREAD = [((i + 1 / 3) / 5, (j + 1 / 3) / 5, 1 - (i + j + 2 / 3) / 5) for i in range(5) for j in range(5 - i)]


def triangle_count(obj: bpy.types.Object) -> int:
    return len(obj.data.polygons)


def diameter(obj: bpy.types.Object) -> float:
    """Of a sphere around the model, centred on the middle of its box."""
    points = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    middle = (points.min(0) + points.max(0)) / 2
    return float(2 * np.linalg.norm(points - middle, axis=1).max())


def _drop_small_parts(mesh: bmesh.types.BMesh, size: float, glowing: set[int]) -> None:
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
        if math.hypot(*box) < size and not any(f.material_index in glowing for v in island for f in v.link_faces):
            small += island
    if len(small) < len(mesh.verts):
        bmesh.ops.delete(mesh, geom=small, context="VERTS")


def _tree(obj: bpy.types.Object) -> BVHTree:
    """For finding the nearest surface."""
    mesh = obj.data
    return BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])


def _corner_colors(mesh: bpy.types.Mesh, layer: bpy.types.Attribute) -> np.ndarray:
    values = np.empty(len(layer.data) * 4, np.float32)
    layer.data.foreach_get("color", values)
    values = values.reshape(-1, 4)
    if layer.domain == "POINT":
        vertices = np.empty(len(mesh.loops), np.int64)
        mesh.loops.foreach_get("vertex_index", vertices)
        values = values[vertices]
    return values


class _Shading:
    """The normals and vertex colours of a detailed mesh, to look up from a simpler one."""

    def __init__(self, mesh: bpy.types.Mesh):
        self.mesh = mesh
        normals = np.empty(len(mesh.loops) * 3, np.float32)
        mesh.corner_normals.foreach_get("vector", normals)
        self.colors = [(layer.name, _corner_colors(mesh, layer)) for layer in mesh.color_attributes]
        self.values = np.column_stack([normals.reshape(-1, 3), *(values for _, values in self.colors)]).reshape(len(mesh.polygons), 3, -1)
        faces = {}
        for face in mesh.polygons:
            faces.setdefault(face.material_index, []).append(face.index)
        points = [v.co for v in mesh.vertices]
        self.faces = faces
        self.trees = {m: BVHTree.FromPolygons(points, [mesh.polygons[i].vertices for i in own]) for m, own in faces.items()}

    def at(self, point: Vector, facing: Vector, material: int) -> np.ndarray | None:
        """The values at the nearest place of the same material that faces about the same way."""
        tree = self.trees[material]
        place, normal, index, distance = tree.find_nearest(point)
        if normal.dot(facing) < SAME_WAY:
            # Often the other side of something thin.
            around = [hit for hit in tree.find_nearest_range(point, distance * 4 + 1e-3) if hit[1].dot(facing) >= SAME_WAY]
            if not around:
                return None
            place, normal, index, distance = min(around, key=lambda hit: hit[3])
        face = self.faces[material][index]
        a, b, c = (self.mesh.vertices[v].co for v in self.mesh.polygons[face].vertices)
        weights = np.asarray(barycentric_transform(place, a, b, c, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))))
        return weights @ self.values[face] if np.isfinite(weights).all() else None


def _copy_shading(simple: bpy.types.Object, full: bpy.types.Object) -> None:
    """Gives the simple mesh the normals and colours of the full one, which hides its large, uneven triangles."""
    source = _Shading(full.data)
    mesh = simple.data
    normals = np.empty(len(mesh.loops) * 3, np.float32)
    mesh.corner_normals.foreach_get("vector", normals)
    normals = normals.reshape(-1, 3)
    own = np.column_stack([normals, *(_corner_colors(mesh, mesh.color_attributes[name]) for name, _ in source.colors)])
    copied = own.copy()
    materials = np.empty(len(mesh.loops), np.int64)
    for face in mesh.polygons:
        for corner in face.loop_indices:
            materials[corner] = face.material_index
            # A little inside the triangle, so that an edge picks the side it belongs to.
            point = mesh.vertices[mesh.loops[corner].vertex_index].co.lerp(face.center, 0.1)
            values = source.at(point, face.normal, face.material_index)
            if values is not None and values[:3] @ np.asarray(face.normal) > 0:
                copied[corner] = values

    # Corners that shared a normal still do, which keeps the file small and edges where they were.
    vertices = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get("vertex_index", vertices)
    shared = _average(copied[:, :3], np.column_stack([vertices, np.rint(normals * 1000).astype(np.int64)]))
    shared /= np.maximum(np.linalg.norm(shared, axis=1, keepdims=True), 1e-9)

    active = mesh.color_attributes.active_color_name
    if source.colors:
        fitted = _fit_colors(mesh, source, copied[:, 3:], np.column_stack([vertices, materials]))
    for number, (name, _) in enumerate(source.colors):
        values = fitted[:, number * 4 : number * 4 + 4]
        mesh.color_attributes.remove(mesh.color_attributes[name])
        mesh.color_attributes.new(name, "FLOAT_COLOR", "CORNER").data.foreach_set("color", values.astype(np.float32).ravel())
    if active:
        mesh.color_attributes.active_color_name = active
    mesh.normals_split_custom_set(shared.tolist())


def _fit_colors(mesh: bpy.types.Mesh, source: _Shading, start: np.ndarray, keys: np.ndarray) -> np.ndarray:
    """Corner colours that come closest to the full mesh all over each triangle, not just at its corners.

    Colours taken at the corners alone would spread the tip of a leaf over all of it. This is a least
    squares fit, solved with conjugate gradients. Corners with the same key share one colour.
    """
    _, first, group = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    group = group.ravel()
    corners, weights, wanted = [], [], []
    for face in mesh.polygons:
        loops = list(face.loop_indices)
        a, b, c = (mesh.vertices[v].co for v in face.vertices)
        for u, v, w in SPREAD:
            value = source.at(a * u + b * v + c * w, face.normal, face.material_index)
            if value is not None:
                corners.append(group[loops])
                weights.append(np.array((u, v, w)) * math.sqrt(face.area))
                wanted.append(value[3:] * math.sqrt(face.area))
    x = _average(start, group[:, None])[first]
    if not corners:
        return x[group]
    corners, weights, wanted = np.array(corners), np.array(weights), np.array(wanted)

    def gather_up(rows: np.ndarray) -> np.ndarray:
        parts = (weights[:, :, None] * rows[:, None, :]).reshape(-1, rows.shape[1])
        return np.stack([np.bincount(corners.ravel(), column, minlength=len(x)) for column in parts.T], axis=1)

    # A slight pull towards the starting colours settles corners that few points speak for.
    pull = 0.02 * np.bincount(corners.ravel(), (weights**2).ravel(), minlength=len(x))[:, None] + 1e-9
    apply = lambda value: gather_up((weights[:, :, None] * value[corners]).sum(axis=1)) + pull * value
    rest = gather_up(wanted) + pull * x - apply(x)
    step, size = rest.copy(), (rest**2).sum(axis=0)
    for _ in range(40):
        moved = apply(step)
        length = size / np.maximum((step * moved).sum(axis=0), 1e-20)
        x, rest = x + length * step, rest - length * moved
        size, before = (rest**2).sum(axis=0), size
        step = rest + step * size / np.maximum(before, 1e-20)
    return np.clip(x, 0, 1)[group]


def _average(values: np.ndarray, keys: np.ndarray) -> np.ndarray:
    """Replaces each row with the average of the rows that have the same key."""
    _, group = np.unique(keys, axis=0, return_inverse=True)
    group = group.ravel()
    count = np.bincount(group)
    return np.stack([np.bincount(group, column) / count for column in values.T], axis=1)[group]


def _mark_borders(obj: bpy.types.Object, glowing: set[int]) -> None:
    """Puts the vertices where a glowing material meets another in a group. Those lines are seen first."""
    mesh = obj.data
    vertices = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get("vertex_index", vertices)
    materials = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get("material_index", materials)
    glows = np.repeat(np.isin(materials, list(glowing)), 3)
    border = (np.bincount(vertices[glows], minlength=len(mesh.vertices)) > 0) & (
        np.bincount(vertices[~glows], minlength=len(mesh.vertices)) > 0
    )
    # At 1 they could not be removed at all.
    obj.vertex_groups.new(name=BORDERS).add(np.flatnonzero(border).tolist(), 0.9, "REPLACE")


def simplified(
    full: bpy.types.Object, name: str, triangles: int, smallest_part: float, glowing: set[int]
) -> tuple[bpy.types.Object, float]:
    """A copy with about this many triangles, without parts smaller than `smallest_part` metres.
    Glowing parts always stay, and `glowing` has their material numbers.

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
    _drop_small_parts(mesh, smallest_part, glowing)
    mesh.to_mesh(copy.data)
    mesh.free()

    _mark_borders(copy, glowing)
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

    _copy_shading(copy, full)
    apart = max(_percentile_distance(copy, _tree(full)), _percentile_distance(full, _tree(copy)))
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
