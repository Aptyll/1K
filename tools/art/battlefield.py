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
STONE, CURB = "#847860", "#726855"
# The sides' colours, muted by a fifth, so that the banners sit below the units and the cores.
GRAPHITE, PEARL, ORANGE = "#23242F", "#DCD9DF", "#BB602F"
JADE, TIP = "#47925F", "#BFCF76"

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
    """A narrow lip that follows the land's edge, then two broken steps of a few big planes, down to the river."""
    steps = (  # top, bottom, how far it stands out, shortest and longest plane, colour
        (-0.5, -2.4, -0.3, 0.9, 1.0, ROCK),
        (-1.7, -5.4, 0.55, 3.8, 5.4, ROCK_LOW),
        (-4.3, RIVER - 0.6, 1.5, 4.6, 6.4, ROCK),
    )
    for index, (top, bottom, out, shortest, longest, color) in enumerate(steps):
        ys = [start]
        while ys[-1] < end - longest * 1.5:
            ys.append(ys[-1] + random.uniform(shortest, longest))
        ys.append(end)
        front, heights = [], []
        for i, y in enumerate(ys):
            # Corners go in and out in turn, so that each plane catches the light differently from the next.
            jut = 0 if index == 0 else (0.55 if i % 2 else -0.25) + random.uniform(-0.15, 0.15)
            front.append((edge(y, bank) - bank * (out + jut), y))
            heights.append(top if index == 0 else top - random.uniform(0, 0.5))
        back = bank * 10.5
        upper = [(x, y, z) for (x, y), z in zip(front, heights)]
        lower = [(x - bank * 0.35, y, bottom) for x, y in front]
        inner = [(back, y) for _, y in reversed(front)]
        upper += [(x, y, z) for (x, y), z in zip(inner, reversed(heights))]
        lower += [(x, y, bottom) for x, y in inner]
        part = solid([upper, lower], color, 0.0 if index == 0 else 0.2)
        if index == 0:
            part.data.shade_smooth()
            part.data.set_sharp_from_angle(angle=math.radians(40))


def gorge():
    random.seed(11)
    for bank in (-1, 1):
        cliff(bank, UNDER_ROAD, FAR)
        cliff(bank, -FAR, -UNDER_ROAD)
    corners = [(-12, -FAR), (12, -FAR), (12, FAR), (-12, FAR)]
    solid([[(x, y, z) for x, y in corners] for z in (RIVER, RIVER - 0.4)], WATER, roughness=0.35)


def fold(u, v):
    """How far the cloth stands out from the pole: one soft fold, deeper towards the free lower edge."""
    return 0.24 * math.sin(u * math.tau * 0.8) * (0.8 - v) - 0.1 * (0.5 - v) ** 2


def cloth(outline, centre, size, tilt, front, thick, color, out):
    """A thick piece of cloth facing the camera, leaning back by `tilt` so that it shows from above."""
    mesh = bmesh.new()
    face = mesh.faces.new([mesh.verts.new((u, 0, v)) for u, v in outline])
    extruded = bmesh.ops.extrude_face_region(mesh, geom=[face])["geom"]
    for part in extruded:
        if isinstance(part, bmesh.types.BMVert):
            part.co.y = 1
    for i in range(-9, 10):  # cuts, so that it can bend
        for normal, at in (((1, 0, 0), (i / 7, 0, 0)), ((0, 0, 1), (0, 0, i / 3))):
            every = [*mesh.verts, *mesh.edges, *mesh.faces]
            bmesh.ops.bisect_plane(mesh, geom=every, plane_co=at, plane_no=normal, dist=1e-4)
    for vertex in mesh.verts:
        u, side, v = vertex.co
        depth = front + side * thick + fold(u, v)
        vertex.co = (
            centre[0] + u * size[0],
            depth * math.cos(tilt) + v * size[1] * math.sin(tilt) - out,
            centre[1] + v * size[1] * math.cos(tilt) - depth * math.sin(tilt),
        )
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    data = bpy.data.meshes.new("cloth")
    mesh.to_mesh(data)
    mesh.free()
    data.materials.append(material(color))
    data.shade_smooth()
    data.set_sharp_from_angle(angle=math.radians(40))
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("cloth", data))


# Outlines about 1 wide and 1 high, with the pole at u = 0. Robots cut straight, nature grows a leaf.
SHIELD = [(0, 0.5), (-1, 0.5), (-1, -0.22), (-0.5, -0.5), (0, -0.22)]
# Points at the enemy.
CHEVRON = [(-0.76, 0.3), (-0.5, 0.3), (-0.2, 0.06), (-0.5, -0.18), (-0.76, -0.18), (-0.46, 0.06)]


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


def banners(centre_z, size, tilt, gap, out=0.0):
    """`out` hangs them that far towards the camera."""
    for flat, thick, front, color in ((SHIELD, 0.14, -0.07, ORANGE), (CHEVRON, 0.1, -0.13, PEARL)):
        cloth(flat, (-gap, centre_z), size, tilt, front, thick, color, out)
    for flat, thick, front, color in ((leaf(), 0.14, -0.07, JADE), (leaf(0.55), 0.1, -0.13, TIP)):
        cloth(flat, (gap, centre_z), (size[0] * 1.25, size[1] * 1.08), tilt, front, thick, color, out)


def halfstone(height):
    """A slim version of the road's curb post: a stone split in two, square for robots and round for nature."""
    deep, cleft, wide = 0.5, 0.13, 0.62

    def block(outline, z0, z1, color, bevel):
        solid([[(x, y, z) for x, y in outline] for z in (z1, z0)], color, bevel)

    def rect(x0, x1, half):
        return [(x0, -half), (x1, -half), (x1, half), (x0, half)]

    turns = [math.pi * (i / 8 - 0.5) for i in range(9)]
    block(rect(-wide - 0.12, wide + 0.12, deep + 0.12), -0.3, 0.38, CURB, 0.08)
    block(rect(-wide, -cleft, deep), 0.3, height, STONE, 0.1)
    block([(cleft + (wide - cleft) * math.cos(t), deep * math.sin(t)) for t in turns], 0.3, height, STONE, 0.1)


def post_far():
    """Rises over a crowd at the far curb."""
    halfstone(1.05)
    box(0, 0, 0.3, 5.3, 0.24, 0.24, GRAPHITE, 0.05, 0.8)
    box(0, 0, 5.25, 5.55, 0.34, 0.34, STONE, 0.08, 0.5)
    box(0, -0.04, 5.0, 5.14, 2.7, 0.14, GRAPHITE, 0.03)
    banners(3.95, (1.25, 2.3), 0.3, 0.16)


def post_near():
    """Low, so it never hides the fight behind it. The cloth hangs clear of the stone and of the bridge's parapet."""
    halfstone(0.62)
    banners(1.05, (1.0, 1.1), 1.1, 0.08, 0.35)


def inlay(outline, color, top):
    """Enamel set into the flat top of one half of the road's curb post, `field-post` in tools/art/stone_road.py.

    That top lies at 1.05 m, and a rim of its stone stays free around the enamel.
    """
    solid([[(x, y, z) for x, y in outline] for z in (top, 1.0)], color, 0.02)


def cap_robots():
    """The chevron of the robots' banner."""
    inlay([(-0.62, -0.47), (-0.1, -0.47), (-0.1, 0.47), (-0.62, 0.47)], ORANGE, 1.08)
    inlay([(-0.54, 0.32), (-0.36, 0.32), (-0.17, 0), (-0.36, -0.32), (-0.54, -0.32), (-0.35, 0)], PEARL, 1.11)


def cap_nature():
    """The leaf of nature's banner."""
    turns = [math.pi * (i / 10 - 0.5) for i in range(11)]
    inlay([(0.1 + 0.53 * math.cos(t), 0.48 * math.sin(t)) for t in turns], JADE, 1.08)
    sides = [i / 6 for i in range(7)]
    width = [0.17 * math.sin(math.pi * t**0.8) for t in sides]
    points = [(w, 0.36 - 0.72 * t) for t, w in zip(sides, width)] + [(-w, 0.36 - 0.72 * t) for t, w in list(zip(sides, width))[-2:0:-1]]
    lean = -0.35
    turned = [(x * math.cos(lean) - y * math.sin(lean), x * math.sin(lean) + y * math.cos(lean)) for x, y in points]
    inlay([(0.31 + x, y) for x, y in turned], TIP, 1.11)


def build(name, make):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make()
    export(os.path.join(CONTENT, name, f"{name}.glb"), kind="prop")


if __name__ == "__main__":
    MODELS = {
        "field-gorge": gorge,
        "field-post-far": post_far,
        "field-post-near": post_near,
        "field-cap-robots": cap_robots,
        "field-cap-nature": cap_nature,
    }
    for each, maker in MODELS.items():
        if len(sys.argv) < 2 or each in sys.argv[1:]:
            build(each, maker)
