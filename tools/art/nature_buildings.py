"""Builds nature's four unit buildings and its harvester, and exports the game models.

    python tools/art/nature_buildings.py                 # needs `pip install bpy==5.3.1 numpy`
    python tools/art/nature_buildings.py --blend FILE    # also saves them side by side for a picture

Same language as Firstfrond (see bases.py): plum roots, jade growth, pale tips. Each building is the big
version of what its creature is known for. Metres, Z up, facing -Y, which is the lane.
"""

import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bases import (CONTENT, JADE, JADE_DEEP, JADE_LIGHT, LIME, PINK, PLUM, PLUM_LIGHT, TAU, Piece,  # noqa: E402
                   build, frame, fused, materials, polar, ramp, rgb, tube_rings)
from export_glb import export  # noqa: E402

UP = Vector((0, 0, 1))
PALE = "#EDF3A8"


def wood(piece, tubes, triangles, height, extra=None):
    """Melts (points, radii) tubes into one trunk with roots, darkest at the ground."""
    bark = Piece("bark")
    for points, radii in tubes:
        bark.tube(points, radii, PLUM, "wood", 12, 4)
    verts, faces = fused([(m[0], m[1]) for m in bark.meshes], .055, triangles)
    colors = [ramp([(0, PLUM), (.6, PLUM_LIGHT), (1, "#94607A")], v.z / height) for v in verts]
    if extra:
        colors = [extra(v, c) for v, c in zip(verts, colors)]
    piece.add(verts, faces, colors, "wood")
    return BVHTree.FromPolygons(verts, faces)


def thatch(piece, skin, x, y, back, length, width):
    """A leaf that lies on the wood below (x, y), pointing along `back` and lifting at its tip."""
    spot, normal, _, _ = skin.ray_cast(Vector((x, y, 6)), -UP)
    if spot:
        along = Vector(back) - normal * Vector(back).dot(normal)
        piece.leaf(length, width, frame(spot - normal * .06, along.normalized() + normal * .32, normal), 0, -.35, cup=-.22, thickness=.06, rows=7)


def roots(foot, angles, length, thick, rise=.8):
    """Tubes that run out from a foot and sink into the ground."""
    out = []
    for i, angle in enumerate(angles):
        a, bend, reach, k = math.radians(angle), .16 * (-1) ** i, length * (1, .84, .93)[i % 3], thick * (1, .8, .9)[i % 3]

        def at(r, turn, z):
            return Vector(foot) + polar(r, turn, z)
        out.append(([at(.1, a, rise), at(reach * .35, a, rise * .6), at(reach * .62, a + bend, .2), at(reach * .85, a + bend * .5, .1), at(reach, a + bend, -.08)],
                    [k * 1.3, k * 1.25, k * .8, k * .45, k * .1]))
    return out


def grown(piece, points, radii, stops, sides=12, steps=5):
    """A smooth horn or stem whose colour runs from root to tip."""
    (rings,) = tube_rings(points, radii, sides, steps)
    piece.rings(rings, [ramp(stops, i / (len(rings) - 1)) for i in range(len(rings))], "leaf")


def sickle(piece, turn, radius, sweep, width, rise, foot=Vector()):
    """A long blade bent sideways like a drawn cut, climbing from root to tip."""
    rows, spine, sides, normals, widths = 12, [], [], [], []
    for i in range(rows + 1):
        t = i / rows
        a = turn + sweep * t ** 1.3
        spine.append(foot + polar(.35 + radius * t ** .9, a, .35 + rise * t ** 1.6))
        widths.append(max(.015, width * math.sin(math.pi * (.12 + .88 * t) ** .8) ** .8))
    for i in range(rows + 1):
        along = (spine[min(i + 1, rows)] - spine[max(i - 1, 0)]).normalized()
        side = UP.cross(along).normalized()
        sides.append(side)
        normals.append(along.cross(side))
    stops = [(0, JADE_DEEP), (.4, JADE), (.75, JADE_LIGHT), (1, LIME)]
    piece.lens(spine, sides, normals, widths, .09, .25, lambda t, s: ramp(stops, t).lerp(rgb(PALE), .75 if s < -.9 and t > .15 else 0), "leaf", half=2)


def spiky(piece, centre, radius):
    """A burr: a pink ball under thick pale spikes."""
    n, count = 14, 26
    ball = [centre + polar(radius * math.sin(math.pi * j / 9), TAU * i / n, radius * math.cos(math.pi * j / 9)) for j in range(1, 9) for i in range(n)]
    faces = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(7) for i in range(n)]
    faces += [tuple(range(n)), tuple(range(8 * n - 1, 7 * n - 1, -1))]
    piece.add(ball, faces, [ramp([(0, "#A31C66"), (1, PINK)], (p.z - centre.z) / radius / 2 + .5) for p in ball], "leaf")
    for i in range(count):
        z = 1 - 2 * (i + .5) / count
        d = Vector((math.sqrt(1 - z * z) * math.cos(i * 2.39996), math.sqrt(1 - z * z) * math.sin(i * 2.39996), z)) * radius
        grown(piece, [centre + d * .83, centre + d * 1.2, centre + d * 1.7], [radius * .28, radius * .18, .015], [(0, PINK), (.4, "#FF9CCB"), (1, PALE)], 6, 2)


def bud(piece, seed, radius):
    """A glowing seed that a nest of leaves holds."""
    n, face = 16, Vector((0, -.67, .74))
    ball = [seed + polar(radius * math.sin(math.pi * j / 9), TAU * i / n, -1.15 * radius * math.cos(math.pi * j / 9)) for j in range(1, 9) for i in range(n)]
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(7) for i in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range(7 * n, 8 * n))]
    piece.add(ball, faces, PINK, "glow-seed", uvs=[(min(.98, max(.02, (p - seed).normalized().dot(face))), .25) for p in ball])
    for i in range(6):
        d = polar(1, TAU * i / 6, 0)
        piece.leaf(2 * radius, .7 * radius, frame(Vector((seed.x, seed.y, .06)) + d * .5 * radius, d + UP * .35, UP), 0, .9, cup=.3, thickness=.05, rows=6)


def cup(piece, foot, size):
    """A green cup full of nectar."""
    at = Matrix.Translation(foot) @ Matrix.Scale(size, 4)
    piece.revolve([(.001, 0), (.3, .02), (.6, .28), (.68, .6), (.74, .72), (.6, .74), (.52, .6), (.001, .56)], JADE_LIGHT, "leaf", segments=16, at=at)
    piece.revolve([(.001, .5), (.54, .5), (.56, .62), (.36, .72), (.001, .76)], "#C9E03A", "glow-nectar", segments=16, at=at)


def tank_grove():
    """A leafy hump that carries the ram's two great curled horns."""
    b = Piece("nature-tank-grove")
    hump = ([Vector(p) for p in ((0, 1.5, .3), (0, .9, 1.15), (0, .05, 1.5), (0, -.8, 1.25), (0, -1.35, .45))], [.55, .95, 1.05, .85, .4])
    brow = ([Vector((s * .82, -.75, 2.5 - .06 * abs(s))) for s in (-1, -.35, .35, 1)], [.44, .48, .48, .44])  # the horns grow out of it
    skin = wood(b, [hump, brow, *roots((0, -.3, 0), (-155, -122, -90, -58, -25, 15, 60, 120, 165), 2.1, .42, 1.1)], 2000, 2.4)
    for s in (-1, 1):
        points, radii = [], []
        for i in range(17):
            t = i / 16
            a = math.radians(125 - 430 * t)
            r = .8 * (1 - t) ** .75 + .18
            points.append(Vector((s * (1.0 + .35 * t + r * math.cos(a) * (1 + .25 * (t < .1))), -.75 - .75 * t, 1.55 + r * math.sin(a))))
            radii.append(.4 * (1 - t) ** .7 + .03)
        grown(b, points, radii, [(0, "#2A6B44"), (.42, "#5C9A4C"), (.68, "#BDD274"), (1, "#F3F5C0")], 12, 3)
    # a thatch of big leaves, front to back, so each row covers the roots of the one behind it
    for row, y in enumerate((-1.15, -.6, 0, .6, 1.15)):
        for k in (-.62, 0, .62) if row % 2 else (-.85, -.3, .3, .85):
            thatch(b, skin, k * (.75 if row in (0, 4) else 1), y, (k * .7, 1, 0), (.85, 1.1, 1.25, 1.2, .95)[row], .42)
    # a shaggy fringe over the brow, so that it is a head of leaves and not a pot
    for k in range(5):
        x = (k - 2) * .36
        b.leaf((1.5, 1.75, 2.0, 1.75, 1.5)[k], .42, frame(Vector((x, -.8, 3.02)), (x * .5, -1, -.25), (0, -.25, 1)), 0, -1.5, cup=-.25, thickness=.06, rows=7)
    # level 2: a fan of great leaves behind the brow
    two = Piece(f"{b.name}-2")
    for k in range(5):
        a = math.radians(90 + (k - 2) * 34)
        d = Vector((math.cos(a), .35, math.sin(a)))
        two.leaf((1.7, 2.0, 2.2, 2.0, 1.7)[k], .5, frame(Vector((d.x * .5, .75, 1.7 + d.z * .4)), d, (0, -1, .4)), 0, -.35, cup=-.25, thickness=.07, rows=8)
    # level 3: a second pair of horns, below the first
    three = Piece(f"{b.name}-3")
    for s in (-1, 1):
        grown(three, [Vector((s * .6, -.7, 1.15)), Vector((s * 1.2, -1.2, .7)), Vector((s * 1.7, -1.75, .55)), Vector((s * 1.75, -2.2, .95)), Vector((s * 1.45, -2.35, 1.4))],
              [.36, .34, .27, .17, .03], [(0, "#2A6B44"), (.42, "#5C9A4C"), (.68, "#BDD274"), (1, "#F3F5C0")], 12, 4)
    return b, two, three


def runner_grove():
    """A wheel of sickle blades around three buds that are ready to run."""
    b, rnd = Piece("nature-runner-grove"), random.Random(3)
    wood(b, [([Vector((0, 0, .1)), Vector((0, 0, .5)), Vector((0, 0, .85))], [1.0, .75, .5]), *roots((0, 0, 0), range(-170, 180, 45), 1.7, .24, .6)], 1300, 1.0)
    for k in range(7):
        turn = TAU * k / 7 + rnd.uniform(-.06, .06)
        big = (1, .78)[k % 2]
        sickle(b, turn, 1.85 * big, 1.25, .42 * big, 1.75 * big, Vector((0, 0, .1)))
    for k in range(3):
        d = polar(1, TAU * k / 3 - TAU / 4, 0)
        root = Vector((0, 0, .7)) + d * .36
        grown(b, [root, root + d * .16 + UP * .35, root + d * .2 + UP * .75, root + d * .08 + UP * 1.2], [.2, .36, .3, .03],
              [(0, JADE), (.5, LIME), (1, PALE)], 10, 4)
    # three great blades more for each level, wider and higher than the wheel
    more = []
    for level in (2, 3):
        extra = Piece(f"{b.name}-{level}")
        for k in range(3):
            sickle(extra, TAU * (k + .5 * (level - 2) + .1) / 3, 2.3, 1.1, .5, 2.5, Vector((0, 0, .1)))
        more.append(extra)
    return b, *more


def shooter_grove():
    """A forked root drawn like a slingshot, with one great burr in the cup."""
    b = Piece("nature-shooter-grove")
    tubes = roots((0, 0, 0), (-155, -115, -65, -25, 40, 90, 140), 1.9, .28)
    tubes.append(([Vector((0, .1, 0)), Vector((0, .05, .5)), Vector((0, 0, .95))], [.75, .55, .5]))
    for s in (-1, 1):
        tubes.append(([Vector((0, 0, .6)), Vector((s * .75, -.1, 1.15)), Vector((s * 1.25, -.25, 1.95)), Vector((s * 1.2, -.4, 2.7)), Vector((s * 1.55, -.5, 3.1))],
                      [.5, .42, .34, .27, .06]))
    wood(b, tubes, 2400, 3.0)
    burr = Vector((0, .75, 1.95))
    for s in (-1, 1):  # the band, stretched back from both prongs
        grown(b, [Vector((s * 1.22, -.36, 2.5)), Vector((s * 1.0, .1, 2.2)), burr + Vector((s * .55, .1, -.1)), burr + Vector((0, .5, -.35))], [.17, .12, .14, .2], [(0, JADE_LIGHT), (1, JADE)], 8, 4)
        for k, z in enumerate((1.9, 2.55)):
            b.leaf(1.0 - .2 * k, .32, frame(Vector((s * 1.3, -.2, z)), (s, .15, .5), (0, -.3, 1)), 0, -.9, cup=-.25, thickness=.05, rows=6)
    spiky(b, burr, .6)
    # one smaller burr for each level, waiting at the foot
    more = []
    for level, s in ((2, -1), (3, 1)):
        extra = Piece(f"{b.name}-{level}")
        spiky(extra, Vector((s * 1.35, -1.15, .62)), .46)
        for k in range(4):
            d = polar(1, TAU * k / 4 + .5, 0)
            extra.leaf(.95, .32, frame(Vector((s * 1.35, -1.15, .06)) + d * .15, d + UP * .3, UP), .1, .5, cup=.3, thickness=.05, rows=6)
        more.append(extra)
    return b, *more


def giant_grove():
    """A den shaped like the giant's mane: a rooted arch under great leaves, with something awake inside."""
    b = Piece("nature-giant-grove")
    arch = [Vector((1.3 * math.cos(a), -.55 - .1 * math.sin(a), .35 + 1.75 * math.sin(a))) for a in (math.pi * i / 8 for i in range(9))]
    tubes = [(arch, [.5, .5, .48, .5, .55, .5, .48, .5, .5]),
             ([Vector((0, .35, 1.15)), Vector((0, .9, 1.15)), Vector((0, 1.5, .75)), Vector((0, 1.9, .15))], [1.15, 1.2, .95, .45])]
    for s in (-1, 1):
        tubes += roots((s * 1.4, -.55, 0), (-90 + s * 78, -90 + s * 32, -90 - s * 14), 1.35, .3, .9)
    tubes += roots((0, .7, 0), (15, 50, 130, 165), 2.0, .3)

    def hollow(v, c):
        inside = math.hypot(v.x, v.z - .6) < 1.15 and v.y > -.75
        return rgb("#2A1530") if inside and v.y < .3 else c
    skin = wood(b, tubes, 3600, 2.6, hollow)
    n = 8
    for ring, (length, wide, push, back) in enumerate(((1.75, .72, .1, .95), (1.2, .56, -.3, .35))):
        for i in range(n - ring):
            a = math.pi * (i + .5 * ring + .15) / (n - .7)
            d = Vector((math.cos(a), 0, math.sin(a)))
            root = Vector((1.3 * math.cos(a), -.6 + push, .35 + 1.75 * math.sin(a))) + d * .34
            size = length * (.72 + .28 * math.sin(a)) * (1, .85)[i % 2]
            b.leaf(size, wide, frame(root, d + Vector((0, back, .1)), Vector((0, -1, .2)) + d * .5), 0, -.55, cup=-.28, thickness=.05, rows=7)
    for row, y in enumerate((.35, .85, 1.35)):  # the mane thins out down the back
        for k in (-.7, 0, .7) if row % 2 else (-.36, .36):
            thatch(b, skin, k, y, (k * .6, 1, 0), 1.1 - .12 * row, .42)
    bud(b, Vector((0, -.95, .62)), .38)
    # level 2: a higher mane behind the first
    two = Piece(f"{b.name}-2")
    for k in range(5):
        a = math.radians(90 + (k - 2) * 30)
        d = Vector((math.cos(a), .55, math.sin(a)))
        two.leaf((2.0, 2.3, 2.5, 2.3, 2.0)[k], .68, frame(Vector((d.x * 1.2, .2, .9 + d.z * 1.2)), d, (0, -1, .5)), 0, -.35, cup=-.25, thickness=.07, rows=8)
    # level 3: two more buds, one at each foot
    three = Piece(f"{b.name}-3")
    for s in (-1, 1):
        bud(three, Vector((s * 1.95, -1.75, .5)), .3)
    return b, two, three


def harvester():
    """Three cups of nectar in a low bed of broad leaves."""
    b = Piece("nature-harvester")
    for k in range(8):
        d = polar(1, TAU * (k + .25) / 8, 0)
        b.leaf((2.0, 1.65)[k % 2], (.68, .5)[k % 2], frame(d * .1 + UP * (.1 + .08 * (k % 2)), d + UP * .25, UP), .1, -.5, cup=.3, thickness=.05, rows=7)
    for k, size in enumerate((1.0, .84, .92)):
        c = polar(.78, TAU * k / 3 - TAU / 4 + .3, .12)
        cup(b, c, size)
    # two more cups for each level, outside the first three
    more = []
    for level in (2, 3):
        extra = Piece(f"{b.name}-{level}")
        for k in (0, 1):
            cup(extra, polar(1.95, TAU * (k / 2 + (level - 2) / 4) + .35, .1), .78)
        more.append(extra)
    return b, *more


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = materials()
    objects = [build(piece, made) for make in (tank_grove, runner_grove, shooter_grove, giant_grove, harvester) for piece in make()]
    if "--blend" in sys.argv:  # one column for each building, one row for each level
        c = bpy.data.collections.new("nature-buildings")
        for o in objects:
            c.objects.link(o)
        bpy.data.libraries.write(sys.argv[sys.argv.index("--blend") + 1], {c}, fake_user=True)
    for o in objects:
        for other in objects:
            other.hide_render = other is not o
        export(os.path.join(CONTENT, o.name, o.name + ".glb"), "building")


if __name__ == "__main__":
    main()
