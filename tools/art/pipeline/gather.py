"""Turns whatever is in a Blender scene into plain meshes at rest."""

import re

import bpy
import numpy as np

from . import ArtError

#: An empty of this name says where another model's glowing heart is, so that it lights this model too.
HEART_MARKER = "heart-marker"
SOLID_TYPES = {"MESH", "CURVE", "SURFACE", "FONT", "META"}
#: Outputs of a Texture Coordinate node, and the attribute that keeps each one.
COORDINATES = {"Object": "part-object", "Generated": "part-generated"}


def open_collection(name: str | None) -> None:
    """Shows only one collection. Without a name, a lone one that is in no scene, as in a benchmark piece."""
    scene = bpy.context.scene
    if name is None:
        if scene.objects or len(bpy.data.collections) != 1:
            return
        name = bpy.data.collections[0].name
    collection = bpy.data.collections.get(name)
    if collection is None:
        raise ArtError(f'There is no collection called "{name}". There is: {", ".join(c.name for c in bpy.data.collections)}.')
    for other in list(scene.collection.children):
        scene.collection.children.unlink(other)
    for loose in list(scene.collection.objects):
        scene.collection.objects.unlink(loose)
    scene.collection.children.link(collection)
    bpy.context.view_layer.update()


def find_rig() -> bpy.types.Object | None:
    rigs = [o for o in bpy.context.scene.objects if o.type == "ARMATURE" and not o.hide_render]
    if len(rigs) > 1:
        raise ArtError(f"A model has one skeleton at most. This has {', '.join(r.name for r in rigs)}.")
    if not rigs:
        return None
    rig = rigs[0]
    offset = max(abs(rig.matrix_world[i][j] - (i == j)) for i in range(4) for j in range(4))
    if offset > 1e-4:
        raise ArtError(f'Skeleton "{rig.name}" is moved, turned or scaled. Select it and use Object > Apply > All Transforms.')
    return rig


def find_heart_marker() -> tuple[tuple[float, float, float], float] | None:
    """The centre and radius of the visible heart marker. Call it before gather, which hides everything."""
    empties = [o for o in bpy.context.scene.objects if o.type == "EMPTY" and plain_name(o.name) == HEART_MARKER]
    markers = [o for o in empties if o.visible_get() and not o.hide_render]
    if not markers:
        return None
    if len(markers) > 1:
        raise ArtError(f"A model has one {HEART_MARKER} at most. This has {len(markers)}.")
    centre, _, scale = markers[0].matrix_world.decompose()
    if min(scale) <= 0 or max(scale) - min(scale) > 0.01 * max(scale):
        raise ArtError(f"The scale of the {HEART_MARKER} is the heart's radius, so it must be the same on all axes and above 0.")
    return tuple(centre), scale.x


def _bone_above(obj: bpy.types.Object) -> str | None:
    while obj:
        if obj.parent_type == "BONE":
            return obj.parent_bone
        obj = obj.parent
    return None


def _attach(copy: bpy.types.Object, bone: str | None, rig: bpy.types.Object) -> None:
    """Checks that every vertex follows a bone. A part parented to a bone follows it completely."""
    bones = rig.data.bones
    if bone is not None:
        copy.vertex_groups.clear()
        copy.vertex_groups.new(name=bone).add(range(len(copy.data.vertices)), 1.0, "REPLACE")
        return
    for group in list(copy.vertex_groups):
        if group.name not in bones:
            copy.vertex_groups.remove(group)
    loose = sum(1 for v in copy.data.vertices if not any(g.weight > 0 for g in v.groups))
    if loose:
        raise ArtError(f'"{copy["part"]}" has {loose} vertices that follow no bone. Weight them, or parent the part to a bone.')


def gather(rig: bpy.types.Object | None) -> list[bpy.types.Object]:
    """Copies every visible part, with its modifiers and instances made real, and hides the originals."""
    scene = bpy.context.scene
    if rig:
        rig.data.pose_position = "REST"
        for obj in scene.objects:
            for modifier in obj.modifiers:
                if modifier.type == "ARMATURE":
                    modifier.show_viewport = False

    left_out = {o.name for o in scene.objects if o.type in SOLID_TYPES and (o.hide_render or not o.visible_get())}
    graph = bpy.context.evaluated_depsgraph_get()
    found = []
    for instance in graph.object_instances:
        obj = instance.object
        if not instance.show_self or obj.type not in SOLID_TYPES or obj.name in left_out:
            continue
        mesh = bpy.data.meshes.new_from_object(obj, preserve_all_data_layers=True, depsgraph=graph)
        if not mesh.polygons:
            bpy.data.meshes.remove(mesh)
            continue
        materials = [slot.material and slot.material.original for slot in obj.material_slots]
        holder = instance.parent if instance.is_instance else obj
        found.append((obj.name, mesh, materials, instance.matrix_world.copy(), _bone_above(holder.original)))
    if left_out:
        print(f"Left out because they are hidden: {', '.join(sorted(left_out))}")
    if not found:
        raise ArtError("There is nothing visible to export.")

    for obj in scene.objects:
        obj.hide_render = True
    copies = []
    for name, mesh, materials, matrix, bone in found:
        copy = bpy.data.objects.new(f"part {name}", mesh)
        copy["part"] = name
        copy.matrix_world = matrix
        scene.collection.objects.link(copy)
        if len(mesh.materials) == 0 or None in materials:
            raise ArtError(f'"{name}" has faces without a material.')
        for index, material in enumerate(materials):
            mesh.materials[index] = material
        if rig:
            _attach(copy, bone, rig)
        copies.append(copy)
    bpy.context.view_layer.update()
    return copies


def _remember_coordinates(part: bpy.types.Object) -> None:
    """Stores the coordinates that materials may use, because joining the parts changes them."""
    mesh = part.data
    points = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    low, size = points.min(0), np.ptp(points, axis=0)
    for output, values in (("Object", points), ("Generated", (points - low) / np.maximum(size, 1e-9))):
        layer = mesh.attributes.new(COORDINATES[output], "FLOAT_VECTOR", "POINT")
        layer.data.foreach_set("vector", values.astype(np.float32).ravel())


def _use_remembered_coordinates(tree: bpy.types.NodeTree) -> None:
    for node in list(tree.nodes):
        if node.bl_idname == "ShaderNodeGroup" and node.node_tree:
            if any(inner.bl_idname in ("ShaderNodeTexCoord", "ShaderNodeGroup") for inner in node.node_tree.nodes):
                node.node_tree = node.node_tree.copy()
                _use_remembered_coordinates(node.node_tree)
        if node.bl_idname != "ShaderNodeTexCoord" or node.object:
            continue
        for output, attribute in COORDINATES.items():
            for link in list(node.outputs[output].links):
                reader = tree.nodes.new("ShaderNodeAttribute")
                reader.attribute_name = attribute
                tree.links.new(reader.outputs["Vector"], link.to_socket)


def join(parts: list[bpy.types.Object], name: str) -> bpy.types.Object:
    """Turns the parts into one mesh in model space, made of triangles."""
    for part in parts:
        _remember_coordinates(part)
        part.data.transform(part.matrix_world)
        if part.matrix_world.determinant() < 0:
            part.data.flip_normals()
        part.matrix_world.identity()
    whole = parts[0]
    if len(parts) > 1:
        with bpy.context.temp_override(active_object=whole, object=whole, selected_editable_objects=parts, selected_objects=parts):
            bpy.ops.object.join()
    for slot in whole.material_slots:
        slot.material = slot.material.copy()
        if slot.material.node_tree:
            _use_remembered_coordinates(slot.material.node_tree)
    whole.name = whole.data.name = name
    apply_modifier(whole, "TRIANGULATE")
    return whole


def apply_modifier(obj: bpy.types.Object, kind: str, **settings) -> None:
    modifier = obj.modifiers.new("step", kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def plain_name(name: str) -> str:
    """Blender's name without the .001 it adds to copies."""
    return re.sub(r"\.\d+$", "", name)
