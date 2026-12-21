"""Builds the living ram, nature's tank.

    python tools/art/nature_tank.py [shared-scene.blend]

A stubborn animal of twisted plum wood under overlapping leaves, caught just before it
charges: head down, shoulders high, hips small. Its curled horns are its biggest shape.
"""

import math
import os
import sys

import numpy as np

from nature_kit import Creature, leg_bones, limb, tube, turned

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "nature-motion"))
import rig  # noqa: E402

GLB = "src/modules/units-nature/content/nature-tank/nature-tank.glb"


def legs():
    """Points from hip to ankle. The feet are staggered, as if in mid-step."""
    out = []
    for s in (-1, 1):
        step = 0.20 * s
        out.append((s, 0.20, 0.27, [0.31, 0.33, 0.23, 0.20], [(0.58, 0.42 * s, 1.20), (0.64 + step, 0.84 * s, 0.98), (0.52 + step, 0.92 * s, 0.50), (0.60 + step, 0.93 * s, 0.21)]))
        out.append((s, 0.14, 0.18, [0.22, 0.23, 0.15, 0.13], [(-0.72, 0.24 * s, 0.84), (-0.52 - step, 0.54 * s, 0.72), (-0.78 - step, 0.62 * s, 0.38), (-0.66 - step, 0.64 * s, 0.15)]))
    return out


def bones(head):
    """Named so that the four-legged motion in tools/art/nature-motion fits."""
    out = {
        "root": (None, (-0.3, 0, 0.6), (-0.3, 0, 0.8)),
        "hips": ("root", (-0.35, 0, 0.98), (-0.9, 0, 0.84)),
        "tail_1": ("hips", (-1.05, 0, 0.9), (-1.25, 0, 1.05)),
        "tail_2": ("tail_1", (-1.25, 0, 1.05), (-1.5, 0, 1.16)),
        "tail_3": ("tail_2", (-1.5, 0, 1.16), (-1.8, 0, 1.2)),
        "spine": ("root", (-0.35, 0, 1.0), (0.25, 0, 1.2)),
        "chest": ("spine", (0.25, 0, 1.2), (0.8, 0, 1.18)),
        "neck": ("chest", (0.8, 0, 1.18), (1.05, 0, 0.92)),
        "head": ("neck", (1.05, 0, 0.92), tuple(head((1.84, 0, 0.68)))),
        "mane_1": ("neck", (0.9, 0, 1.2), (0.98, 0.04, 2.6)),
        "mane_2": ("neck", (0.92, 0.12, 0.98), (0.88, 1.14, 2.02)),
        "mane_3": ("neck", (0.92, -0.12, 0.98), (0.88, -1.14, 2.12)),
        "mane_4": ("chest", (0.7, 0, 1.6), (-0.4, 0, 1.9)),
    }
    for (s, _, _, _, path), name in zip(legs(), ("front", "back") * 2):
        x, y, _ = path[3]
        out |= leg_bones(name, "chest" if name == "front" else "hips", s, path, (x + 0.2, y, 0.06))
    return out


def build():
    ram = Creature("nature-tank")
    head = turned((1.0, 0, 1.0), yaw=0.22, nod=0.16, scale=1.34, shift=(0.02, 0, -0.12))

    ram.bones = bones(head)

    shapes = limb([(-1.1, 0, 0.78), (-0.7, 0, 0.88), (0, 0, 1.12), (0.55, 0, 1.30), (0.95, 0, 1.08), (1.2, 0, 0.90)],
                  [0.20, 0.34, 0.50, 0.62, 0.42, 0.28], strands=9, twist=0.35, flat=0.9)
    skull = tube([(1.0, 0, 1.0), (1.32, 0, 0.98), (1.6, 0, 0.80), (1.78, 0, 0.62)], [0.25, 0.29, 0.19, 0.07], 14, 14, 0.8)
    shapes.append(([head(np.array(v)) for v in skull[0]], skull[1]))
    for s, foot, _, radii, path in legs():
        shapes += limb(path, radii, strands=6)
        x, y, z = path[-1]
        size = foot / 0.20
        shapes.append(tube([(x - 0.24 * size, y, z + 0.05), (x - 0.12 * size, y, z), (x + 0.2 * size, y, z - 0.05)],
                           [0.03, 0.19 * size, 0.12 * size], 12, 12, 0.75))
        for angle in (-0.75, 0, 0.75):
            ahead, out = math.cos(angle) * size, math.sin(angle) * size
            shapes.append(tube([(x + 0.1 * ahead, y + 0.1 * out, z), (x + 0.3 * ahead, y + 0.3 * out, z + 0.03), (x + 0.52 * ahead, y + 0.52 * out, 0.02)],
                               [0.14 * size, 0.125 * size, 0.015], 12, 10))
    ram.body(shapes, triangles=3700, voxel=0.028)

    # Back: three rows, each one broad leaf along the spine and one down each flank. The first row is
    # the largest and brightest, and the rest step down towards the tail.
    for row, (x, middle, radius, length, width, tone) in enumerate([(-0.66, 0.80, 0.46, 0.80, 0.34, 0.62), (-0.26, 0.92, 0.60, 0.92, 0.47, 0.80), (0.42, 1.08, 0.82, 1.38, 0.76, 1.0)]):
        for angle in (-1.02, 1.02, 0):
            out = np.array([0, math.sin(angle), math.cos(angle)])
            reach = lambda along, r: np.array([along, 0, middle + 0.18 * (along - x)]) + out * [0, 1.12 * r, r]
            ram.bone = "mane_4" if (row, angle) == (2, 0) else ("hips", "spine", "chest")[row]
            curl = 0.30 if (row, angle) == (1, 1.02) else 0.03
            ram.leaf([reach(x + 0.32, radius * 0.74), reach(x + 0.1, radius * 0.98), reach(x - length * 0.42, radius * 1.09),
                      reach(x - length * 0.86, radius * 1.10 + curl)],
                     width * (1 if angle == 0 else 0.88), out + [0.12, 0, 0], thickness=0.055, cup=-0.36,
                     green=(0.2, 0.5), tip=0.78, glow=(0.6, 0.99) if angle == 0 and row == 2 else None, tone=tone)

    # Neck shield: three petals, tallest in the middle.
    for s in (-1, 1):
        ram.bone = "mane_2" if s > 0 else "mane_3"
        ram.leaf([(0.92, 0.12 * s, 0.98), (1.12, 0.42 * s, 1.18), (1.14, 0.84 * s, 1.62), (0.88, 1.14 * s, 2.12 if s < 0 else 2.02)],
                 0.45, (1, 0.12 * s, 0.12), thickness=0.07, cup=-0.22, glow=(0.42, 0.99))
    ram.bone = "mane_1"
    ram.leaf([(0.88, 0, 1.2), (1.16, 0, 1.46), (1.24, 0, 1.98), (0.98, 0.04, 2.6)], 0.52, (1, 0, 0.1), thickness=0.07,
             cup=-0.24, glow=(0.42, 0.99))

    # Leg guards.
    for (s, _, width, _, path), name in zip(legs(), ("front", "back") * 2):
        ram.bone = f"{name}_lower_{'L' if s > 0 else 'R'}"
        _, knee, shin, ankle = [np.array(p) for p in path]
        ram.leaf([knee + (0.06, 0.14 * s, 0.34), knee + (0.2, 0.3 * s, 0.08), shin + (0.2, 0.25 * s, 0), ankle + (0.2, 0.2 * s, 0.08)],
                 width, (0.55, s, 0.1), thickness=0.05, cup=-0.42, rings=7)

    ram.move, ram.bone = head, "head"
    for s in (-1, 1):
        # Horns curl out and forward, high enough that the road shows between them and the legs.
        ram.horn([(1.22, 0.16 * s, 1.14), (1.08, 0.58 * s, 1.44), (0.98, 0.90 * s, 1.36), (1.10, 1.04 * s, 1.14), (1.38, 1.04 * s, 1.08), (1.66, 0.92 * s, 1.34)],
                 [0.17, 0.21, 0.19, 0.15, 0.09, 0.006], rings=13, sides=8, change=(0.0, 0.3))
        ram.eye((1.32, 0.265 * s, 1.03), (1.62, 0.19 * s, 0.86), 0.075, (0, s, 0.3))
    ram.leaf([(1.12, 0, 1.26), (1.42, 0, 1.22), (1.67, 0, 1.04), (1.84, 0, 0.68)], 0.235, (0, 0, 1), thickness=0.06, cup=-0.45,
             green=(0, 0.1), tip=0.2)
    ram.move, ram.bone = lambda p: p, "tail_1"
    for s in (-1, 1):
        ram.leaf([(-1.15, 0.04 * s, 1.0), (-1.45, 0.16 * s, 1.2), (-1.76, 0.3 * s, 1.26 - 0.1 * s)], 0.2, (0, 0.4 * s, 1),
                 thickness=0.045, rings=7)
    ram.finish(height=2.7)
    return ram


if __name__ == "__main__":
    ram = build()
    rig.animate(ram.objects[1], ram.name)
    ram.save(GLB, *([sys.argv[1], "nature-tank"] if len(sys.argv) > 1 else []))
