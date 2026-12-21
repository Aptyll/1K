"""Builds export-check.glb, a small rigged courier robot that goes through every step of the export.

    python tools/art/export-check.py

It is made like a real unit: separate detailed parts, each parented to a bone, node materials that need
baking, more triangles than allowed, and three clips. It is a test, not a unit of the game.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(HERE)
from export_glb import export  # noqa: E402

OUTPUT = os.path.join(HERE, "../../src/modules/export-check/content/export-check/export-check.glb")

#: Head and tail of each bone, and its parent.
BONES = {
    "hips": ((0, 0, 0.62), (0, 0, 0.72), None),
    "body": ((0, 0, 0.72), (0, 0, 1.2), "hips"),
    "thigh.L": ((0.2, 0, 0.62), (0.22, -0.1, 0.36), "hips"),
    "shin.L": ((0.22, -0.1, 0.36), (0.22, 0.04, 0.1), "thigh.L"),
    "foot.L": ((0.22, 0.04, 0.1), (0.22, -0.2, 0.05), "shin.L"),
}
for _name, (_head, _tail, _parent) in list(BONES.items()):
    if _name.endswith(".L"):
        _mirror = tuple((-p[0], p[1], p[2]) for p in (_head, _tail))
        BONES[_name[:-1] + "R"] = (*_mirror, _parent.replace(".L", ".R"))


def linear(hex_color):
    values = (int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5))
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values] + [1]


def material(name, color, roughness, metallic=0.0, low_color=None, glow=0.0):
    """With `low_color`, the colour blends up each part, which only a bake can carry into the game."""
    mat = bpy.data.materials.new(name)
    tree = mat.node_tree
    shader = tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = linear(color)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if glow:
        shader.inputs["Emission Color"].default_value = linear(color)
        shader.inputs["Emission Strength"].default_value = glow
    if low_color:
        ramp = tree.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = linear(low_color), linear(color)
        ramp.color_ramp.elements[1].position = 0.6
        split = tree.nodes.new("ShaderNodeSeparateXYZ")
        tree.links.new(tree.nodes.new("ShaderNodeTexCoord").outputs["Generated"], split.inputs[0])
        tree.links.new(split.outputs["Z"], ramp.inputs["Factor"])
        tree.links.new(ramp.outputs["Color"], shader.inputs["Base Color"])
    return mat


def build_rig():
    rig = bpy.data.objects.new("courier", bpy.data.armatures.new("courier"))
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail, parent) in BONES.items():
        bone = rig.data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        bone.parent = rig.data.edit_bones[parent] if parent else None
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


class Builder:
    def __init__(self, rig):
        self.rig = rig

    def box(self, name, bone, size, at, mat, taper=1.0, bevel=0.03, turn=0.0, bulge=0.0):
        """A rounded block. `taper` scales its lower end, and `bulge` swells its sides."""
        bpy.ops.mesh.primitive_cube_add(size=1)
        obj = bpy.context.object
        obj.name = name
        for vert in obj.data.vertices:
            wide = taper if vert.co.z < 0 else 1
            vert.co = Vector((vert.co.x * size[0] * wide, vert.co.y * size[1] * wide, vert.co.z * size[2]))
        if bulge:
            step = obj.modifiers.new("cuts", "SUBSURF")
            step.subdivision_type, step.levels = "SIMPLE", 4
            step = obj.modifiers.new("bulge", "CAST")
            step.factor, step.size = bulge, max(size) / 2
            step = obj.modifiers.new("round", "SUBSURF")
            step.levels = 1
        else:
            step = obj.modifiers.new("bevel", "BEVEL")
            step.width, step.segments = bevel, 4
        self._finish(obj, bone, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "X"), mat)

    def tube(self, name, bone, radius, start, end, mat):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=(Vector(end) - Vector(start)).length)
        obj = bpy.context.object
        obj.name = name
        step = obj.modifiers.new("bevel", "BEVEL")
        step.width, step.segments, step.limit_method = radius * 0.3, 3, "ANGLE"
        direction = Vector(end) - Vector(start)
        place = Matrix.Translation((Vector(start) + Vector(end)) / 2) @ direction.to_track_quat("Z", "Y").to_matrix().to_4x4()
        self._finish(obj, bone, place, mat)

    def _finish(self, obj, bone, place, mat):
        obj.data.materials.append(mat)
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.parent, obj.parent_type, obj.parent_bone = self.rig, "BONE", bone
        bpy.context.view_layer.update()
        obj.matrix_world = place


def build_parts(rig):
    shell = material("pearl-shell", "#EAE7EF", 0.35, low_color="#A9A3BD")
    frame = material("dark-frame", "#23242F", 0.5, 0.4)
    paint = material("painted-metal", "#D9601F", 0.4)
    heart = material("heart-glow", "#FFA12B", 0.4, glow=2.5)
    build = Builder(rig)

    build.box("shell", "body", (0.74, 0.6, 0.66), (0, 0.02, 1.0), shell, taper=0.72, bulge=0.45)
    build.box("cap", "body", (0.3, 0.5, 0.08), (0, 0.02, 1.33), paint, bevel=0.035)
    build.box("brow", "body", (0.5, 0.12, 0.2), (0, -0.27, 1.06), frame, bevel=0.05, turn=-0.12)
    build.box("eye", "body", (0.36, 0.05, 0.08), (0, -0.335, 1.07), heart, bevel=0.02, turn=-0.12)
    build.box("pack", "body", (0.42, 0.2, 0.4), (0, 0.38, 1.02), paint, bevel=0.045)
    build.box("strap", "body", (0.1, 0.22, 0.43), (0, 0.38, 1.02), frame, bevel=0.02)
    build.tube("waist", "hips", 0.15, (0, 0, 0.6), (0, 0, 0.78), frame)
    for side, sign in (("L", 1), ("R", -1)):
        build.tube(f"hip.{side}", f"thigh.{side}", 0.1, (sign * 0.12, 0, 0.62), (sign * 0.32, 0, 0.62), frame)
        build.box(f"thigh.{side}", f"thigh.{side}", (0.17, 0.2, 0.3), (sign * 0.22, -0.05, 0.5), shell, taper=0.75, bevel=0.05, turn=-0.37)
        build.tube(f"knee.{side}", f"shin.{side}", 0.065, (sign * 0.13, -0.1, 0.36), (sign * 0.31, -0.1, 0.36), frame)
        build.tube(f"shin.{side}", f"shin.{side}", 0.05, BONES[f"shin.{side}"][0], BONES[f"shin.{side}"][1], frame)
        build.box(f"foot.{side}", f"foot.{side}", (0.24, 0.42, 0.13), (sign * 0.22, -0.04, 0.066), shell, taper=1.15, bevel=0.04)
        build.box(f"toe.{side}", f"foot.{side}", (0.2, 0.08, 0.07), (sign * 0.22, -0.25, 0.05), paint, bevel=0.02)


def animate(rig, name, frames, pose):
    """`pose(t)` gives, for t from 0 to 1, each bone's turn about its own X axis and the hips' height."""
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data_create().action = action
    for frame in range(0, frames + 1, 2):
        turns, height = pose(frame / frames)
        for bone in rig.pose.bones:
            bone.rotation_mode = "XYZ"
            bone.rotation_euler = (turns.get(bone.name, 0), 0, 0)
            bone.keyframe_insert("rotation_euler", frame=frame)
        rig.pose.bones["hips"].location = (0, height, 0)
        rig.pose.bones["hips"].keyframe_insert("location", frame=frame)


def idle(t):
    breath = math.sin(t * math.tau)
    return {"body": 0.03 * breath}, 0.0


def walk(t):
    turns = {"body": 0.1 + 0.04 * math.cos(2 * t * math.tau)}
    for side, start in (("L", 0), ("R", 0.5)):
        phase = (t + start) * math.tau
        swing, lift = math.sin(phase), max(0, math.cos(phase))
        turns[f"thigh.{side}"] = 0.45 * swing + 0.35 * lift
        turns[f"shin.{side}"] = -0.8 * lift
        turns[f"foot.{side}"] = -0.45 * swing + 0.45 * lift
    return turns, 0.03 * math.cos(2 * t * math.tau)


def attack(t):
    """Leans back, strikes with the head and settles."""
    if t < 0.4:
        lean = -0.35 * math.sin(t / 0.4 * math.pi / 2)
    elif t < 0.55:
        lean = -0.35 + 0.95 * (t - 0.4) / 0.15
    else:
        lean = 0.6 * (1 - (t - 0.55) / 0.45) ** 2
    return {"body": lean}, 0.0


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    rig = build_rig()
    build_parts(rig)
    animate(rig, "idle", 60, idle)
    animate(rig, "move", 24, walk)
    animate(rig, "attack", 30, attack)


if __name__ == "__main__":
    build()
    export(OUTPUT, kind="unit")
