"""Builds the burrsling, nature's shooter.

    python tools/art/nature_shooter.py [shared-scene.blend]

A small animal braced on four legs under a tail much too big for it. The tail arches over
its back and holds a huge glowing burr, ready to be thrown over the front line.
"""

import math
import os
import sys

import numpy as np

from nature_kit import TIP, Creature, curve, leg_bones, limb, tube

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "nature-motion"))
import rig  # noqa: E402

GLB = "src/modules/units-nature/content/nature-shooter/nature-shooter.glb"

TAIL = [(-0.7, 0, 0.86), (-1.38, 0, 1.16), (-1.70, 0, 1.90), (-1.36, 0, 2.58), (-0.78, 0, 2.76)]
TAIL_RADII = [0.37, 0.37, 0.31, 0.25, 0.26]
BURR = np.array([-0.16, 0, 3.02])


def legs():
    """Side, and points from hip to ankle. The front pair reaches forward to brace for the throw."""
    out = []
    for s in (-1, 1):
        step = 0.08 * s
        out.append((s, [(0.40, 0.26 * s, 0.86), (0.62 + step, 0.68 * s, 0.84), (0.70 + step, 0.88 * s, 0.42), (0.82 + step, 0.92 * s, 0.13)]))
        out.append((s, [(-0.55, 0.26 * s, 0.80), (-0.66 - step, 0.68 * s, 0.78), (-0.92 - step, 0.86 * s, 0.40), (-0.86 - step, 0.90 * s, 0.13)]))
    return out


def bones():
    """The body and legs use the names of the four-legged motion. The tail does the throwing."""
    out = {
        "root": (None, (-0.1, 0, 0.5), (-0.1, 0, 0.7)),
        "hips": ("root", (-0.1, 0, 0.88), (-0.6, 0, 0.84)),
        "tail_1": ("hips", TAIL[0], TAIL[1]),
        "tail_2": ("tail_1", TAIL[1], TAIL[2]),
        "tail_3": ("tail_2", TAIL[2], TAIL[3]),
        "hand": ("tail_3", TAIL[3], TAIL[4]),
        "burr": ("hand", tuple(BURR), tuple(BURR + (0.3, 0, 0))),
        "spine": ("root", (-0.1, 0, 0.88), (0.2, 0, 0.92)),
        "chest": ("spine", (0.2, 0, 0.92), (0.55, 0, 0.92)),
        "neck": ("chest", (0.55, 0, 0.92), (0.78, 0, 0.9)),
        "head": ("neck", (0.78, 0, 0.9), (1.5, 0, 0.6)),
    }
    for (s, path), name in zip(legs(), ("front", "back") * 2):
        x, y, _ = path[3]
        out |= leg_bones(name, "chest" if name == "front" else "hips", s, path, (x + 0.18, y, 0.05))
    return out


def build():
    slinger = Creature("nature-shooter")
    slinger.bones = bones()
    shapes = limb([(-0.85, 0, 0.8), (-0.3, 0, 0.9), (0.35, 0, 0.92), (0.8, 0, 0.88)], [0.30, 0.42, 0.41, 0.22], strands=7, twist=0.4, flat=0.85)
    shapes += limb(TAIL, TAIL_RADII, strands=5, twist=1.2)
    shapes.append(tube([(0.7, 0, 0.9), (1.02, 0, 0.92), (1.3, 0, 0.78), (1.5, 0, 0.6)], [0.24, 0.27, 0.18, 0.05], 14, 14, 0.8))
    for s, path in legs():
        shapes += limb(path, [0.20, 0.20, 0.14, 0.12], strands=5)
        foot = np.array(path[-1])
        for ahead, out in ((0.30, -0.18), (0.38, 0.04 * s), (0.28, 0.22), (-0.2, 0)):
            shapes.append(tube([foot, foot + (ahead / 2, out / 2, 0.0), foot + (ahead, out, -0.12)], [0.10, 0.09, 0.012], 10, 10))
    slinger.body(shapes, triangles=1800, voxel=0.026)

    # Back: two rows of broad leaves, split along the spine so the tail rises between them.
    for x, radius, width in ((-0.28, 0.50, 0.40), (0.26, 0.54, 0.44)):
        for angle in (-1.0, 1.0, 0):
            out = np.array([0, math.sin(angle), math.cos(angle)])
            reach = lambda along, r: np.array([along, 0, 0.80]) + out * [0, 1.15 * r, r]
            flare = 0.12 if angle else 0.0
            slinger.bone = "chest" if x > 0 else "hips"
            slinger.leaf([reach(x + 0.34, radius * 0.72), reach(x + 0.12, radius * 1.0), reach(x - 0.34, radius * 1.12), reach(x - 0.72, radius * 1.10 + flare)],
                         width, out + [0.1, 0, 0], thickness=0.05, cup=-0.34, rings=8, green=(0.2, 0.55))

    # Tail: overlapping leaves on the outside of the arch, which is the side the camera sees.
    path = curve(TAIL, 101)
    centre = np.array([-0.60, 0, 1.80])
    for start, end, width, slinger.bone in ((66, 99, 0.33, "tail_3"), (36, 78, 0.40, "tail_2"), (4, 48, 0.44, "tail_1")):
        points, away = [], None
        for lift, k in zip((0.08, 0.28, 0.37, 0.46), np.linspace(start, end, 4).astype(int)):
            away = (path[k] - centre) / np.linalg.norm(path[k] - centre)
            points.append(path[k] + away * lift)
        middle = path[(start + end) // 2] - centre
        slinger.leaf(points, width, middle / np.linalg.norm(middle), thickness=0.045, cup=-0.5, rings=8)

    # The hand: four short leaves that hold the burr from below and behind. The burr stays the biggest
    # and brightest shape, or the tail looks like a second head.
    slinger.bone = "burr"
    slinger.bulb(BURR, 0.60, sides=12)
    grip, throw = np.array([-0.82, 0, 2.72]), np.array([0.94, 0, 0.34])
    slinger.bone = "hand"
    lift = np.array([-0.34, 0, 0.94])
    for angle in (1.15, -1.15, 2.35, -2.35):
        d = lift * math.cos(angle) + np.array([0, 1, 0]) * math.sin(angle)
        slinger.leaf([grip + d * 0.14, grip + throw * 0.17 + d * 0.48, grip + throw * 0.48 + d * 0.70, grip + throw * 0.82 + d * 0.88],
                     0.31, d, thickness=0.045, cup=-0.35, rings=8)
    slinger.bone = "burr"
    for d in ((-0.15, 0, 1), (0.85, 0, 0.35), (0.1, 0.95, 0.3), (0.1, -0.95, 0.3)):
        d = np.array(d, float) / np.linalg.norm(d)
        slinger.horn([BURR + d * 0.50, BURR + d * 0.70, BURR + d * 0.96], [0.25, 0.16, 0.006], rings=3, sides=5, start=TIP)

    for (s, path), name in zip(legs(), ("front", "back") * 2):
        slinger.bone = f"{name}_lower_{'L' if s > 0 else 'R'}"
        _, knee, shin, ankle = [np.array(p) for p in path]
        slinger.leaf([knee + (0.0, -0.06 * s, 0.24), knee + (0.10, 0.17 * s, 0.10), shin + (0.13, 0.16 * s, 0.02), ankle + (0.13, 0.12 * s, 0.05)],
                     0.20, (0.4, s, 0.3), thickness=0.045, cup=-0.42, rings=7)

    slinger.bone = "head"
    # Head: the hood is the lightest leaf, as on the ram and the sickleleaf.
    slinger.leaf([(0.66, 0, 1.18), (0.98, 0, 1.24), (1.32, 0, 1.06), (1.60, 0, 0.66)], 0.27, (0, 0, 1), thickness=0.06, cup=-0.42, rings=8,
                 green=(0, 0.1), tip=0.2)
    for s in (-1, 1):
        slinger.leaf([(0.80, 0.18 * s, 1.10), (1.04, 0.31 * s, 1.08), (1.26, 0.25 * s, 0.94), (1.44, 0.12 * s, 0.76)], 0.12, (0.2, 0.7 * s, 1),
                     thickness=0.04, cup=-0.4, rings=6)
        slinger.eye((1.04, 0.26 * s, 0.92), (1.32, 0.17 * s, 0.78), 0.07, (0, s, 0.3))
    slinger.finish(height=2.1)
    return slinger


if __name__ == "__main__":
    slinger = build()
    rig.animate(slinger.objects[1], slinger.name)
    slinger.save(GLB, *([sys.argv[1], "nature-shooter"] if len(sys.argv) > 1 else []))
