"""Builds the living ram, nature's tank.

    python tools/art/nature_ram.py [shared-scene.blend]

A low, heavy animal of twisted plum wood under overlapping leaves. Its horns and
neck shield point where it charges, and its back reads as a row of leaves from above.
"""

import math
import sys

import numpy as np

from nature_kit import Creature, limb, tube

GLB = "src/modules/units-nature/content/nature-ram/nature-ram.glb"


def turned(pivot, yaw, tilt):
    """Turns the head on its neck, so the animal is not perfectly symmetrical."""
    c, s = math.cos(yaw), math.sin(yaw)
    ct, st = math.cos(tilt), math.sin(tilt)
    turn = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]])
    return lambda p: pivot + turn @ (p - pivot)


def legs():
    """Points from hip to ankle. The feet are staggered, as if in mid-step."""
    out = []
    for s in (-1, 1):
        step = 0.12 * s
        out.append((s, 0.20, 0.27, [0.31, 0.33, 0.23, 0.20], [(0.58, 0.42 * s, 1.20), (0.64 + step, 0.84 * s, 0.98), (0.52 + step, 0.92 * s, 0.50), (0.60 + step, 0.93 * s, 0.21)]))
        out.append((s, 0.15, 0.21, [0.27, 0.27, 0.17, 0.15], [(-0.72, 0.30 * s, 1.02), (-0.62 - step, 0.66 * s, 0.80), (-0.82 - step, 0.72 * s, 0.42), (-0.74 - step, 0.74 * s, 0.17)]))
    return out


def build():
    ram = Creature("nature-ram")
    head = turned(np.array([1.0, 0, 1.0]), 0.24, 0.10)

    shapes = limb([(-1.18, 0, 0.98), (-0.7, 0, 1.08), (0, 0, 1.24), (0.55, 0, 1.27), (0.95, 0, 1.08), (1.2, 0, 0.95)],
                  [0.28, 0.46, 0.56, 0.57, 0.38, 0.24], strands=9, twist=0.35, flat=0.9)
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

    # Back: three rows, each one broad leaf along the spine and one down each flank.
    for row, (x, radius, length, width) in enumerate([(-0.60, 0.64, 1.02, 0.50), (-0.10, 0.75, 1.12, 0.60), (0.42, 0.78, 1.16, 0.62)]):
        for angle in (-1.02, 1.02, 0):
            out = np.array([0, math.sin(angle), math.cos(angle)])
            reach = lambda along, r: np.array([along, 0, 1.03]) + out * [0, 1.12 * r, r]
            curl = 0.30 if (row, angle) == (1, 1.02) else 0.03
            ram.leaf([reach(x + 0.32, radius * 0.74), reach(x + 0.1, radius * 0.98), reach(x - length * 0.42, radius * 1.09),
                      reach(x - length * 0.86, radius * 1.10 + curl)],
                     width * (1 if angle == 0 else 0.88), out + [0.12, 0, 0], thickness=0.055, cup=-0.36,
                     green=(0.35, 0.65), tip=0.74, glow=(0.6, 0.99) if angle == 0 else None)

    # Neck shield: three petals, tallest in the middle.
    for s in (-1, 1):
        ram.leaf([(0.92, 0.12 * s, 0.98), (1.12, 0.42 * s, 1.18), (1.14, 0.84 * s, 1.62), (0.88, 1.14 * s, 2.12 if s < 0 else 2.02)],
                 0.45, (1, 0.12 * s, 0.12), thickness=0.07, cup=-0.22, glow=(0.42, 0.99))
    ram.leaf([(0.88, 0, 1.2), (1.16, 0, 1.46), (1.24, 0, 1.98), (0.98, 0.04, 2.6)], 0.52, (1, 0, 0.1), thickness=0.07,
             cup=-0.24, glow=(0.42, 0.99))

    # Leg guards.
    for s, _, width, _, path in legs():
        _, knee, shin, ankle = [np.array(p) for p in path]
        ram.leaf([knee + (0.06, 0.14 * s, 0.34), knee + (0.2, 0.3 * s, 0.08), shin + (0.2, 0.25 * s, 0), ankle + (0.2, 0.2 * s, 0.08)],
                 width, (0.55, s, 0.1), thickness=0.05, cup=-0.42, rings=7)

    ram.move = head
    for s in (-1, 1):
        ram.horn([(1.24, 0.18 * s, 0.88), (1.50, 0.50 * s, 0.68), (1.86, 0.64 * s, 0.76), (2.08, 0.46 * s, 1.2)], [0.16, 0.15, 0.10, 0.006])
        ram.leaf([(1.08, 0.16 * s, 1.24), (1.34, 0.26 * s, 1.2), (1.56, 0.21 * s, 1.06), (1.78, 0.08 * s, 0.82)], 0.13,
                 (0.2, 0.6 * s, 1), thickness=0.04, cup=-0.4, rings=7)
        ram.eye((1.34, 0.262 * s, 1.0), (1.60, 0.20 * s, 0.86), 0.075, (0, s, 0.3))
    ram.leaf([(1.12, 0, 1.26), (1.44, 0, 1.22), (1.73, 0, 1.04), (1.92, 0, 0.68)], 0.19, (0, 0, 1), thickness=0.06, cup=-0.45,
             green=(0, 0.1), tip=0.2)
    ram.move = lambda p: p
    for s in (-1, 1):
        ram.leaf([(-1.15, 0.04 * s, 1.0), (-1.45, 0.16 * s, 1.2), (-1.8, 0.3 * s, 1.26 - 0.1 * s)], 0.2, (0, 0.4 * s, 1),
                 thickness=0.045, rings=7)
    ram.finish(height=2.7)
    return ram


if __name__ == "__main__":
    build().save(GLB, *([sys.argv[1], "nature-tank"] if len(sys.argv) > 1 else []))
