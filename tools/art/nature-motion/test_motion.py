"""Checks every nature clip on Hollowmane's proportions, or on any rigged model.

    python tools/art/nature-motion/test_motion.py [MODEL.blend UNIT]
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import motion  # noqa: E402
import rig  # noqa: E402


def load(path=None):
    if not path:
        with open(os.path.join(HERE, "hollowmane_joints.json")) as f:
            return motion.Skeleton(json.load(f))
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(path))
    return rig.skeleton_of(next(o for o in bpy.context.scene.objects if o.type == "ARMATURE"))


def check(name, skeleton):
    """Returns a list of problems with one clip."""
    clip, problems = motion.CLIPS[name](), []
    frames, stretched = motion.bake(name, skeleton)
    size = skeleton.size

    def tip(frame, bone):
        at, turned = frame[bone]
        return at + turned @ (skeleton.tail[bone] - skeleton.head[bone]) * size

    bones = [b for b in skeleton.bones if b != "root"]
    worst = max((amount for _, amount in stretched), default=1)
    if worst > 1.06:
        problems.append(f"a leg would have to stretch to {100 * worst:.0f}% to reach its foot")
    lowest = min((tip(f, b).z, b) for f in frames for b in bones)
    if lowest[0] < -0.03 * size:
        problems.append(f"{lowest[1]} goes {-lowest[0]:.2f} m under the ground")
    end_gap = max((tip(frames[0], b) - tip(frames[-1], b)).length for b in bones)
    if name != "death" and end_gap > (0.001 if clip.loop else 0.25) * size:
        problems.append(f"it ends {end_gap:.3f} m away from where it starts")
    # Only the strike itself may turn a bone faster than this in one frame.
    limit = 85 if name == "attack" else 45
    for a, b in zip(frames, frames[1:]):
        for bone in bones:
            step = math.degrees((a[bone][1].transposed() @ b[bone][1]).to_quaternion().angle)
            if step > limit:
                problems.append(f"{bone} jumps {step:.0f} degrees in one frame")
    if name == "move":
        ground = clip.stride * size / (len(frames) - 1)
        for leg, (_, _, foot) in motion.LEGS.items():
            for i, (a, b) in enumerate(zip(frames, frames[1:])):
                phase = (i / (len(frames) - 1) - clip.lands[leg]) % 1
                if phase < clip.planted - 1 / (len(frames) - 1):
                    slip = (tip(b, foot) - tip(a, foot) - Vector((0, ground, 0))).length
                    if slip > 0.02 * size:
                        problems.append(f"{foot} slides {slip:.3f} m while planted")
    return problems


if __name__ == "__main__":
    model = load(sys.argv[1] if len(sys.argv) > 1 else None)
    failed = False
    for unit, (gait, attack, head_up) in motion.UNITS.items():
        if unit not in sys.argv[2:] and len(sys.argv) > 2:
            continue
        print(unit)
        motion.use(gait, attack, head_up)
        for clip_name in motion.CLIPS:
            found = check(clip_name, model)
            failed |= bool(found)
            label = {"move": gait, "attack": attack}.get(clip_name, clip_name)
            print(label, "ok" if not found else "; ".join(found))
    sys.exit(failed)
