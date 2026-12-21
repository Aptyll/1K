"""Puts every clip from motion.py on a model that has the same bone names.

    python tools/art/nature-motion/rig.py MODEL.blend OUT.blend UNIT     (needs `pip install bpy==5.3.1`)

It also writes OUT.json, with the length of each clip and the moments when feet and horns land.
UNIT is one of the ids in units.py, which picks its clips.
The model stands on Z = 0 and faces -Y. Its bones may be longer, shorter, or parented differently.
"""

import json
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motion  # noqa: E402
import units  # noqa: E402


def skeleton_of(rig):
    place = rig.matrix_world
    return motion.Skeleton({b.name: (b.parent and b.parent.name, place @ b.head_local, place @ b.tail_local) for b in rig.data.bones})


def add_clip(rig, name):
    """Writes one clip to `rig` as an action with a key on every frame."""
    frames, stretched = motion.bake(name, skeleton_of(rig))
    if stretched:
        leg, worst = max(stretched, key=lambda s: s[1])
        print(f"{name}: {leg} is {100 * worst:.0f}% of its length away from its foot at worst")
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data_create().action = action
    world = rig.matrix_world
    rest = {b.name: world @ b.matrix_local for b in rig.data.bones}
    last, sizes = {}, motion.CLIPS[name]().sizes
    for i, frame in enumerate(frames):
        placed = {b: Matrix.Translation(at) @ turned.to_4x4() @ rest[b].to_3x3().to_4x4() for b, (at, turned) in frame.items()}
        for b in rig.pose.bones:
            if b.name not in placed:
                continue
            parent = b.parent
            # Where the bone would be if only its parent had moved.
            carried = rest[b.name] if not parent else placed[parent.name] @ rest[parent.name].inverted() @ rest[b.name]
            place, rotation, _ = (carried.inverted() @ placed[b.name]).decompose()
            if b.name in last and last[b.name].dot(rotation) < 0:
                rotation.negate()
            last[b.name] = rotation.copy()
            b.rotation_mode = "QUATERNION"
            b.rotation_quaternion = rotation
            b.keyframe_insert("rotation_quaternion", frame=i)
            if parent and parent.name == "root":
                b.location = place
                b.keyframe_insert("location", frame=i)
            if b.name in sizes:
                size = max(sizes[b.name](i / (len(frames) - 1) * motion.CLIPS[name].length), 0.001)
                b.scale = (size,) * 3
                b.keyframe_insert("scale", frame=i)
    return action


def add_clips(rig):
    bpy.context.scene.render.fps = motion.FPS
    actions = {name: add_clip(rig, name) for name in motion.CLIPS}
    rig.animation_data.action = actions["idle"]
    return actions


def animate(rig, unit):
    """Gives a model script everything in one call, just before it exports."""
    units.use(unit)
    add_clips(rig)
    print(json.dumps(motion.describe(skeleton_of(rig))))


if __name__ == "__main__":
    source, target, unit = sys.argv[1:4]
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(source))
    model = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    for bone in model.pose.bones:
        bone.matrix_basis.identity()
    animate(model, unit)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(target))
    with open(os.path.splitext(target)[0] + ".json", "w") as f:
        json.dump(motion.describe(skeleton_of(model)), f, indent=2)
