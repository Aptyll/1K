"""Builds the battlefield's models: the river gorge under the bridge, and the pair of posts that mark the front line.

    python tools/art/battlefield.py            (needs `pip install bpy==5.3.1`, Python 3.13)

Blender axes: +X towards nature, -Y towards the camera, +Z up. The bridge crosses the gorge at the origin.
"""

import math
import os
import random
import sys

import bpy  # before bmesh, which comes with it
import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402

CONTENT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/modules/battlefield/content")

# The world's colours belong to "Design lighting presets". Ask there before changing them.
ROCK, ROCK_LOW, WATER = "#6E675E", "#5C564F", "#2F6470"
STONE = "#787268"
GRAPHITE, PEARL, ORANGE, AMBER = "#23242F", "#EAE7EF", "#D9601F", "#FFA12B"
PLUM, JADE, TIP = "#4A2A3C", "#3FA35F", "#CBE06A"

RIVER = -8.0  # RIVER_Y in src/contracts/world.ts
UNDER_ROAD = 6.6  # the bridge fills the middle, so no cliffs there
FAR = 46.0


def edge(y, bank):
    """gorgeEdgeX in src/contracts/world.ts, in Blender's axes."""
    along = -y * bank
    return bank * (6.3 + 0.7 * math.sin(0.35 * along + 0.6) + 0.3 * math.sin(0.83 * along + 2))


def material(color, roughness=0.9):
    name = color[1:]
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*linear, 1)
    shader.inputs["Roughness"].default_value = roughness
    return made


def solid(rings, color, bevel=0.0, roughness=0.9):
    """A closed shape through rings of points, each ring with as many points as the next."""
    mesh = bmesh.new()
    rows = [[mesh.verts.new(point) for point in ring] for ring in rings]
    count = len(rows[0])
    for upper, lower in zip(rows, rows[1:]):
        for i in range(count):
            mesh.faces.new((upper[i], lower[i], lower[(i + 1) % count], upper[(i + 1) % count]))
    mesh.faces.new(rows[0])
    mesh.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    data = bpy.data.meshes.new("part")
    mesh.to_mesh(data)
    mesh.free()
    data.materials.append(material(color, roughness))
    part = bpy.data.objects.new("part", data)
    bpy.context.scene.collection.objects.link(part)
    if bevel:
        modifier = part.modifiers.new("bevel", "BEVEL")
        modifier.width, modifier.segments, modifier.limit_method = bevel, 1, "ANGLE"
    return part


def box(x, y, z0, z1, wide, deep, color, bevel=0.04, top=1.0):
    def ring(z, scale):
        w, d = wide * scale / 2, deep * scale / 2
        return [(x - w, y - d, z), (x + w, y - d, z), (x + w, y + d, z), (x - w, y + d, z)]

    return solid([ring(z1, top), ring(z0, 1)], color, bevel)


def cliff(bank, start, end):
    """Three broken steps of rock, down to the river. The meadow's lip hangs over the highest."""
    steps = ((-0.5, -2.6, -0.3, ROCK), (-2.2, -5.2, 0.65, ROCK_LOW), (-4.7, RIVER - 0.6, 1.5, ROCK))
    for index, (top, bottom, out, color) in enumerate(steps):
        ys = [start]
        while ys[-1] < end - 2.6:
            ys.append(ys[-1] + random.uniform(1.1, 2.6))
        ys.append(end)
        front = []
        for y in ys:
            jut = 0 if index == 0 else random.uniform(-0.45, 0.45)
            front.append((edge(y, bank) - bank * (out + jut), y))
        # Tops rise and fall a little, so the steps read as rock and not as stairs.
        heights = [top - (0 if index == 0 else random.uniform(0, 0.8)) for _ in ys]
        back = bank * 10.5
        upper = [(x, y, z) for (x, y), z in zip(front, heights)]
        lower = [(x - bank * 0.25, y, bottom) for x, y in front]
        inner = [(back, y) for _, y in reversed(front)]
        upper += [(x, y, z) for (x, y), z in zip(inner, reversed(heights))]
        lower += [(x, y, bottom) for x, y in inner]
        solid([upper, lower], color, 0.12)


def gorge():
    random.seed(11)
    for bank in (-1, 1):
        cliff(bank, UNDER_ROAD, FAR)
        cliff(bank, -FAR, -UNDER_ROAD)
    corners = [(-12, -FAR), (12, -FAR), (12, FAR), (-12, FAR)]
    solid([[(x, y, z) for x, y in corners] for z in (RIVER, RIVER - 0.4)], WATER, roughness=0.35)


def panel(outline, centre, size, tilt, front, thick, color, bevel=0.03):
    """A flat shape facing the camera, leaning back by `tilt` so that it shows from above."""
    cx, cz = centre
    rings = []
    for depth in (front, front + thick):
        rings.append(
            [
                (
                    cx + u * size[0],
                    depth * math.cos(tilt) + v * size[1] * math.sin(tilt),
                    cz + v * size[1] * math.cos(tilt) - depth * math.sin(tilt),
                )
                for u, v in outline
            ]
        )
    return solid(rings, color, bevel)


# Outlines about 1 wide and 1 high, with the pole at u = 0. Robots cut straight, nature grows a leaf.
SHIELD = [(0, 0.5), (-1, 0.5), (-1, -0.22), (-0.5, -0.5), (0, -0.22)]
CHEVRON = [(-0.14, 0.12), (-0.5, -0.12), (-0.86, 0.12), (-0.86, -0.08), (-0.5, -0.32), (-0.14, -0.08)]


def leaf(scale=1.0):
    """A leaf that leans away from the pole and ends in a tip."""
    points = []
    for i in range(9):  # outer side, from the top tip down
        t = i / 8
        points.append((0.62 + 0.42 * math.sin(math.pi * t**0.8) - 0.42 * t, 0.5 - t))
    for i in range(1, 8):  # inner side, back up
        t = 1 - i / 8
        points.append((0.62 - 0.46 * math.sin(math.pi * t**0.9) - 0.42 * t, 0.5 - t))
    middle = (sum(p[0] for p in points) / len(points), 0)
    return [(middle[0] + (u - middle[0]) * scale, v * scale) for u, v in points]


def banners(centre_z, size, tilt, gap):
    for flat, thick, front, color in ((SHIELD, 0.14, -0.07, ORANGE), (CHEVRON, 0.1, -0.13, PEARL)):
        panel(flat, (-gap, centre_z), size, tilt, front, thick, color)
    for flat, thick, front, color in ((leaf(), 0.14, -0.07, JADE), (leaf(0.55), 0.1, -0.13, TIP)):
        panel(flat, (gap, centre_z), (size[0] * 1.25, size[1] * 1.08), tilt, front, thick, color)


def post_far():
    """Rises over a crowd at the far curb."""
    box(0, 0, 0, 0.95, 1.0, 1.0, STONE, 0.1, 0.86)
    box(0, 0, 0.9, 5.3, 0.24, 0.24, GRAPHITE, 0.05, 0.8)
    box(0, 0, 5.25, 5.6, 0.34, 0.34, AMBER, 0.1, 0.5)
    banners(3.95, (1.25, 2.3), 0.3, 0.16)


def post_near():
    """Under 1.2 m, so it never hides the fight behind it."""
    box(0, 0, 0, 0.55, 1.0, 1.0, STONE, 0.1, 0.86)
    banners(0.8, (1.25, 1.35), 0.95, 0.08)


def build(name, make):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make()
    export(os.path.join(CONTENT, name, f"{name}.glb"), kind="prop")


if __name__ == "__main__":
    for each, maker in (("field-gorge", gorge), ("field-post-far", post_far), ("field-post-near", post_near)):
        if len(sys.argv) < 2 or each in sys.argv[1:]:
            build(each, maker)
