"""Builds the sickleleaf, nature's runner.

    python tools/art/nature_runner.py [shared-scene.blend]

A quick two-legged hunter. Two broad leaf blades sweep forward past its head, so
from above it is an arrow that points where it runs. The dark body keeps the blades apart.
"""

import sys

import numpy as np

from nature_kit import Creature, leg_bones, limb, scythe, tube, turned

GLB = "src/modules/units-nature/content/nature-runner/nature-runner.glb"

# Shoulder to wrist, for the side where Y is positive.
ARM = np.array([(0.24, 0.1, 1.44), (0.08, 0.40, 1.52), (-0.16, 0.62, 1.56), (-0.12, 0.84, 1.72)])
# Hip, knee, heel and foot. One leg reaches forward while the other pushes off.
LEGS = {
    1: [(-0.18, 0.18, 1.06), (0.32, 0.38, 0.86), (-0.02, 0.42, 0.42), (0.24, 0.44, 0.09)],
    -1: [(-0.24, -0.18, 1.04), (0.0, -0.40, 0.72), (-0.60, -0.42, 0.44), (-0.50, -0.44, 0.09)],
}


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
            "blade" + side: ("arm_lower" + side, ARM[3] * (1, s, 1), (1.8, 0.5 * s, 1.18)),
        }
        out |= leg_bones("leg", "hips", s, LEGS[s], np.array(LEGS[s][3]) + (0.18, 0, -0.05))
    return out


def build():
    runner = Creature("nature-runner")
    head = turned((0.8, 0, 1.6), nod=0.05, scale=1.28)
    runner.bones = bones(head)
    shapes = limb([(-0.42, 0, 1.0), (-0.2, 0, 1.06), (0.05, 0, 1.2), (0.3, 0, 1.4), (0.58, 0, 1.54), (0.86, 0, 1.62)],
                  [0.18, 0.28, 0.27, 0.38, 0.24, 0.16], strands=7, twist=0.5)
    shapes += limb([(-0.3, 0, 1.03), (-0.7, 0, 1.02), (-1.05, 0, 1.18)], [0.18, 0.12, 0.08], strands=4, twist=1.4)
    skull = tube([(0.8, 0, 1.58), (1.02, 0, 1.66), (1.27, 0, 1.57), (1.5, 0, 1.41)], [0.12, 0.17, 0.12, 0.02], 14, 12, 0.85)
    shapes.append(([head(v) for v in skull[0]], skull[1]))
    for s in (-1, 1):
        hip, knee, heel, foot = [np.array(p) for p in LEGS[s]]
        shapes += limb([hip, (hip + knee) / 2 + (0.02, 0.03 * s, 0.05), knee, (knee + heel) / 2, heel, foot],
                       [0.19, 0.21, 0.13, 0.115, 0.085, 0.09], strands=5, twist=0.5)
        for ahead, out in ((0.30, -0.16), (0.40, 0), (0.30, 0.16), (-0.2, 0)):
            shapes.append(tube([foot, foot + (ahead / 2, out / 2, 0.02), foot + (ahead, out, -0.075)], [0.08, 0.075, 0.012], 10, 10))
        shapes += limb(ARM * (1, s, 1), [0.16, 0.15, 0.115, 0.12], strands=4, twist=0.8)
    runner.body(shapes, triangles=1250, voxel=0.024)

    for s in (-1, 1):
        hip, knee, heel, _ = [np.array(p) for p in LEGS[s]]
        side = "_L" if s > 0 else "_R"
        runner.bone = "blade" + side
        # The blade is thick, tilted so the camera sees its flat side on both arms, and lit only
        # along its inner cutting edge.
        rise = 0.10 if s < 0 else 0.0
        runner.leaf([(-0.34, 0.74 * s, 1.60), (0.02, 1.02 * s, 1.88 + rise), (0.72, 1.12 * s, 1.92 + rise), (1.42, 0.86 * s, 1.60 + rise), (1.80, 0.50 * s, 1.18 + rise)],
                    0.39, (-0.1, 0.36 + 0.10 * s, 0.9), outline=scythe, thickness=0.085, cup=-0.16, rings=11,
                    green=(-0.4, 0.1), tip=0.35, glow=(0.3, 0.99), glow_side=-s)
        runner.bone = "leg_upper" + side
        runner.leaf([hip + (-0.22, 0.07 * s, 0.16), (hip + knee) / 2 + (-0.06, 0.21 * s, 0.12), knee + (0.12, 0.15 * s, 0.02), (knee + heel) / 2 + (0.13, 0.07 * s, 0)],
                    0.21, (0.25, s, 0.35), thickness=0.05, cup=-0.45, rings=7)
        runner.bone = "tail"
        runner.leaf([(-0.95, 0.03 * s, 1.14), (-1.22, 0.16 * s, 1.36), (-1.62, 0.30 * s, 1.40 + 0.08 * s)], 0.20, (0, 0.4 * s, 1),
                    thickness=0.05, cup=-0.2, rings=7)
        runner.move, runner.bone = head, "head"
        runner.eye((1.08, 0.15 * s, 1.63), (1.36, 0.085 * s, 1.50), 0.06, (0, s, 0.2))
        runner.move = lambda p: p
    runner.move, runner.bone = head, "head"
    # Hood and one long crest leaf: the lightest shapes, so the head is found first.
    runner.leaf([(0.66, 0, 1.82), (0.96, 0, 1.86), (1.28, 0, 1.73), (1.54, 0, 1.50), (1.66, 0, 1.26)], 0.21, (0, 0, 1),
                thickness=0.05, cup=-0.5, green=(0, 0.1), tip=0.15)
    runner.leaf([(0.92, 0, 1.84), (0.58, 0, 2.08), (0.12, 0.03, 2.2), (-0.34, 0.08, 2.1)], 0.19, (0, 0, 1), thickness=0.05, cup=-0.35)
    runner.finish(height=1.35)
    return runner


if __name__ == "__main__":
    build().save(GLB, *([sys.argv[1], "nature-runner"] if len(sys.argv) > 1 else []))
