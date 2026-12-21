"""Builds the sickleleaf, nature's runner.

    python tools/art/nature_runner.py [shared-scene.blend]

A quick two-legged hunter with one job for each shape. A pale head leads, and two great
blades sweep back from it, so from above it is an arrow that points where it runs. The
body between them stays dark and bare, which keeps ten of them apart in a crowd.
"""

import os
import sys

import numpy as np

from nature_kit import PLUM, Creature, leg_bones, limb, scythe, tube, turned

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "nature-motion"))
import rig  # noqa: E402

GLB = "src/modules/units-nature/content/nature-runner/nature-runner.glb"

# Shoulder to wrist, for the side where Y is positive.
ARM = np.array([(0.34, 0.12, 1.42), (0.36, 0.36, 1.56), (0.46, 0.56, 1.62), (0.40, 0.70, 1.74)])
# From the wrist to the tip of the blade.
BLADE = np.array([(0.70, 0.52, 1.66), (0.50, 0.92, 1.84), (-0.05, 1.24, 1.96), (-0.78, 1.26, 1.93), (-1.50, 0.88, 1.70)])
# Hip, knee, heel and foot. One leg reaches forward while the other pushes off.
LEGS = {
    1: [(-0.18, 0.18, 1.06), (0.32, 0.38, 0.86), (-0.02, 0.42, 0.42), (0.24, 0.44, 0.09)],
    -1: [(-0.24, -0.18, 1.04), (0.0, -0.40, 0.72), (-0.60, -0.42, 0.44), (-0.50, -0.44, 0.09)],
}


def mask(t):
    """Outline of the face: a broad brow with a hard corner, then a narrow snout."""
    if t < 0.26:
        return 0.55 + 0.45 * t / 0.26
    return 0.02 + 0.98 * (1 - (t - 0.26) / 0.74) ** 1.25


def bones(head):
    out = {
        "root": (None, (-0.1, 0, 0.7), (-0.1, 0, 0.9)),
        "hips": ("root", (-0.05, 0, 1.12), (-0.42, 0, 1.0)),
        "tail": ("hips", (-0.42, 0, 1.0), (-1.05, 0, 1.18)),
        "chest": ("root", (-0.05, 0, 1.12), (0.5, 0, 1.5)),
        "head": ("chest", (0.8, 0, 1.6), tuple(head((1.5, 0, 1.41)))),
    }
    for s, side in ((1, "_L"), (-1, "_R")):
        out |= {
            "arm_upper" + side: ("chest", ARM[0] * (1, s, 1), ARM[2] * (1, s, 1)),
            "arm_lower" + side: ("arm_upper" + side, ARM[2] * (1, s, 1), ARM[3] * (1, s, 1)),
            "blade" + side: ("arm_lower" + side, ARM[3] * (1, s, 1), BLADE[-1] * (1, s, 1)),
        }
        out |= leg_bones("leg", "hips", s, LEGS[s], np.array(LEGS[s][3]) + (0.18, 0, -0.05))
    return out


def build():
    runner = Creature("nature-runner")
    head = turned((0.8, 0, 1.6), nod=0.05, scale=1.45, shift=(0.12, 0, 0))
    runner.bones = bones(head)
    shapes = limb([(-0.42, 0, 1.0), (-0.2, 0, 1.06), (0.05, 0, 1.2), (0.3, 0, 1.4), (0.58, 0, 1.54), (0.98, 0, 1.62)],
                  [0.18, 0.28, 0.27, 0.38, 0.24, 0.18], strands=7, twist=0.5)
    shapes += limb([(-0.3, 0, 1.03), (-0.7, 0, 1.02), (-1.05, 0, 1.18), (-1.4, 0, 1.42)], [0.18, 0.13, 0.08, 0.02], strands=4, twist=1.4)
    skull = tube([(0.8, 0, 1.58), (1.02, 0, 1.64), (1.27, 0, 1.55), (1.46, 0, 1.40)], [0.12, 0.17, 0.12, 0.02], 14, 12, 0.85)
    shapes.append(([head(v) for v in skull[0]], skull[1]))
    for s in (-1, 1):
        hip, knee, heel, foot = [np.array(p) for p in LEGS[s]]
        shapes += limb([hip, (hip + knee) / 2 + (0.02, 0.03 * s, 0.05), knee, (knee + heel) / 2, heel, foot],
                       [0.21, 0.25, 0.15, 0.125, 0.09, 0.095], strands=5, twist=0.5)
        for ahead, out in ((0.30, -0.16), (0.40, 0), (0.30, 0.16), (-0.2, 0)):
            shapes.append(tube([foot, foot + (ahead / 2, out / 2, 0.02), foot + (ahead, out, -0.075)], [0.08, 0.075, 0.012], 10, 10))
        shapes += limb(ARM * (1, s, 1), [0.18, 0.16, 0.13, 0.12], strands=4, twist=0.8)
    runner.body(shapes, triangles=1500, voxel=0.024)

    for s in (-1, 1):
        # The outer edge cuts, so only that edge is lit. Both blades tilt towards the camera.
        runner.bone = "blade" + ("_L" if s > 0 else "_R")
        runner.leaf(BLADE * (1, s, 1), 0.36, (0, 0.12 * s, 1), outline=scythe, thickness=0.075, cup=-0.16, rings=12,
                    green=(-0.4, 0.1), tip=0.5, glow=(0.12, 0.97), glow_side=-s)
        runner.move, runner.bone = head, "head"
        # Set into the mask, dark round the light, so both eyes show from above.
        runner.horn([(0.90, 0.21 * s, 1.785), (1.08, 0.16 * s, 1.745), (1.32, 0.06 * s, 1.63)], [0.03, 0.075, 0.008], 7, 6, end=PLUM)
        runner.eye((0.98, 0.235 * s, 1.815), (1.26, 0.115 * s, 1.695), 0.055, (0, 0.6 * s, 1.0))
        # Two short horns carry the brow back, in line with the blades.
        runner.leaf([(0.84, 0.17 * s, 1.80), (0.62, 0.27 * s, 1.90), (0.30, 0.34 * s, 1.93)], 0.085, (0, 0, 1), outline=scythe,
                    thickness=0.05, cup=-0.3, rings=5, green=(-2, -1), tip=-6)
        runner.move = lambda p: p
    # One pale mask is the whole face. It is the lightest shape, so the eye finds the front first.
    runner.move, runner.bone = head, "head"
    runner.leaf([(0.60, 0, 1.90), (0.86, 0, 1.86), (1.18, 0, 1.75), (1.46, 0, 1.53), (1.62, 0, 1.28)], 0.30, (0, 0, 1), outline=mask,
                thickness=0.07, cup=-0.5, green=(-2, -1), tip=-6)
    runner.finish(height=1.35)
    return runner


if __name__ == "__main__":
    runner = build()
    rig.animate(runner.objects[1], runner.name)
    runner.save(GLB, *([sys.argv[1], "nature-runner"] if len(sys.argv) > 1 else []))
