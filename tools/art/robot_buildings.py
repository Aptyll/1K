"""Builds the robots' four unit buildings and their harvester, and exports the game models.

    python tools/art/robot_buildings.py                 # needs `pip install bpy==5.3.1 numpy`
    python tools/art/robot_buildings.py --blend FILE    # also saves them side by side for a picture

Same language as Sunhold (see bases.py): dark frames that carry a few folded pearl slabs, one painted
orange part, one light. Each building is the big version of what its unit is known for.
Metres, Z up, facing -Y, which is the lane.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bases import CONTENT, TAU, Piece, armor, build, materials, polar, ramp, rgb  # noqa: E402
from export_glb import export  # noqa: E402

FRONT = Matrix.Rotation(-TAU / 4, 4, "Z")  # turns a slab's outside towards the lane


def move(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def turn(degrees, axis):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def pearl(t):
    return ramp([(0, "#9B92CC"), (.4, "#E0DCEE"), (1, "#FAF6F5")], t)


def paint(t):
    return ramp([(0, "#A33C12"), (1, "#F07A2C")], t)


def lit(t):
    return rgb("#8A78F0")


def dark(t):
    return ramp([(0, "#1B1926"), (1, "#45435C")], t)


def both(shape):
    """Pearl that is brightest in the middle of an arch and deeper at its two feet."""
    return lambda t: shape(math.sin(math.pi * t) ** .7)


def plinth(piece, outline, sides=8, squash=1.0, phase=.5):
    """The dark waisted foot that every robot building stands on: [(radius, height), ...]."""
    top = outline[-1][1]
    piece.rings([[Vector((polar(r, TAU * (i + phase) / sides, z).x, polar(r, TAU * (i + phase) / sides, z).y * squash, z)) for i in range(sides)]
                 for r, z in outline], [dark(z / top) for _, z in outline], "graphite")


def arch(rx, rz, steps=6, start=0.0):
    """Half an oval from right to left, so that a slab along it faces outwards."""
    return [Vector((rx * math.cos(a), 0, rz * math.sin(a))) for a in (start + (math.pi - 2 * start) * i / steps for i in range(steps + 1))]


def crescent(piece, radius, thick, wide, spread, color, material, at, steps=20):
    """A flat blade bent round the middle, widest at the back and pointed at both tips. It lies in the local XY plane."""
    rings, colors = [], []
    for i in range(steps + 1):
        s = 2 * i / steps - 1
        a, w = TAU / 4 + math.radians(spread) * s, max(.02, wide * (1 - abs(s) ** 2.2))
        h = thick * (.25 + .75 * (1 - s * s))
        out = Vector((math.cos(a), math.sin(a), 0))
        # the ridge runs nearer the inside, so the outer flank is one broad facet
        rings.append([out * (radius + w * k) + Vector((0, 0, h * z)) for k, z in ((0, 0), (.12, .55), (.3, 1), (.88, .3), (1, .05), (.8, -.4), (.2, -.5))])
        colors.append(color(1 - s * s))
    piece.rings(rings, colors, material, at)


def orb(piece, centre, radius, facing):
    """A small heart: brightest where it faces `facing`."""
    n, facing = 16, Vector(facing).normalized()
    ball = [centre + polar(radius * math.sin(math.pi * j / 9), TAU * i / n, -radius * math.cos(math.pi * j / 9)) for j in range(1, 9) for i in range(n)]
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(7) for i in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range(7 * n, 8 * n))]
    piece.add(ball, faces, "#FFA12B", "glow-sun", uvs=[(min(.98, max(.02, (p - centre).normalized().dot(facing))), .25) for p in ball])


def tank_foundry():
    """A vault under three thick shells, shut by a shield as big as the guardian's."""
    b = Piece("robot-tank-foundry")
    b.rings([[p + Vector((0, y, 0)) for p in arch(rx, rz, 12)] for y, rx, rz in ((-1.35, 1.5, 1.45), (-1.3, 1.6, 1.55), (1.5, 1.95, 2.3), (1.7, 1.6, 1.9))],
            [dark(.2), dark(.5), dark(.8), dark(.4)], "graphite")
    for y, rx, rz, wide, lean in ((1.0, 2.2, 2.62, .62, 0), (.0, 2.02, 2.28, .5, 0)):
        armor(b, arch(rx, rz, 6), [wide * .8, wide, wide, wide, wide * .8], .26, both(pearl), "pearl", fold=.3, steps=3, at=move(0, y, 0) @ turn(lean, "X"))
    armor(b, arch(1.8, 1.86, 6), [.26, .3, .32, .3, .26], .22, both(paint), "paint", fold=.3, steps=3, at=move(0, -.82, 0))
    door = move(0, -2.02, .02) @ turn(-22, "X") @ FRONT
    armor(b, [Vector((.1, 0, 0)), Vector((.16, 0, .7)), Vector((.14, 0, 1.4)), Vector((.02, 0, 1.95))], [.95, 1.24, 1.2, .8], .24, pearl, "pearl", fold=.2, at=door)
    for a in (-34, 0, 34):
        armor(b, [Vector((.31, 0, .55)), Vector((.33, 0, 1.0)), Vector((.29, 0, 1.45))], [.05, .11, .17], .07, lit, "glow-violet", fold=.05,
              at=door @ move(0, 0, .1) @ turn(a, "X"))
    # level 2: a fourth, taller shell behind the others
    two = Piece(f"{b.name}-2")
    armor(two, arch(2.36, 3.0, 6), [.4, .5, .5, .5, .4], .28, both(pearl), "pearl", fold=.3, steps=3, at=move(0, 1.95, 0))
    armor(two, arch(2.1, 2.72, 6, .3), [.2, .26, .26, .2], .16, both(paint), "paint", fold=.3, steps=3, at=move(0, 1.5, 0))
    # level 3: a standing shield on each side of the door
    three = Piece(f"{b.name}-3")
    for s in (-1, 1):
        stand = move(s * 1.95, -1.55, 0) @ turn(s * 24, "Z") @ turn(-14, "X") @ FRONT
        armor(three, [Vector((.1, 0, 0)), Vector((.16, 0, .6)), Vector((.12, 0, 1.25)), Vector((0, 0, 1.75))], [.5, .68, .64, .3], .24, pearl, "pearl", fold=.25, at=stand)
        armor(three, [Vector((.3, 0, .45)), Vector((.32, 0, .85)), Vector((.27, 0, 1.3))], [.06, .14, .08], .07, lit, "glow-violet", fold=.05, at=stand)
    return b, two, three


def runner_foundry():
    """A drawn bow: a great crescent behind three launch rails, each with a dart ready to go."""
    b = Piece("robot-runner-foundry")
    side = [(-1.95, .0), (-1.85, .22), (.75, 1.12), (1.35, 1.0), (1.55, .0)]
    b.rings([[Vector((x * (.98 - .11 * y), y, z)) for y, z in side] for x in (-1.45, -1.35, 1.35, 1.45)], [dark(.4), dark(.7), dark(.7), dark(.4)], "graphite")
    slope = move(0, -1.85, .24) @ turn(math.degrees(math.atan2(.9, 2.6)), "X")
    for x in (-.86, 0, .86):
        at = slope @ move(x, 0, 0) @ FRONT
        armor(b, [Vector((-.05, 0, .03)), Vector((-1.2, 0, .03)), Vector((-2.4, 0, .03))][::1], [.13, .13, .13], .08, lit, "glow-violet", fold=.05, at=at)
        dart = slope @ move(x, 1.75, .1) @ FRONT
        armor(b, [Vector((.62, 0, .06)), Vector((.2, 0, .24)), Vector((-.4, 0, .3))], [.05, .3, .22], .22, lambda t: pearl(.5 + .5 * t), "pearl", at=dart)
    bow = move(0, -.25, 1.15) @ turn(20, "X")
    crescent(b, 1.72, .5, .92, 118, pearl, "pearl", bow)
    crescent(b, 1.42, .34, .24, 82, paint, "paint", bow @ move(0, 0, .02))
    for s in (-1, 1):
        kerb = slope @ move(s * 1.5, 0, 0) @ turn(s * 6, "Z") @ FRONT
        armor(b, [Vector((.22, 0, -.02)), Vector((-.6, 0, .12)), Vector((-1.55, 0, .1))], [.17, .22, .12], .24, pearl, "pearl", at=kerb)
        b.tube([(s * 1.2, .7, .3), (s * 1.55, .8, .75), (s * 1.75, .9, 1.45)], [.3, .24, .2], "#34324A", "graphite", 8, 4)
    # level 2: a second, wider crescent
    two = Piece(f"{b.name}-2")
    crescent(two, 2.42, .42, .6, 100, pearl, "pearl", move(0, -.1, 1.0) @ turn(16, "X"))
    # level 3: one more rail on each side, with its dart
    three = Piece(f"{b.name}-3")
    for s in (-1, 1):
        at = move(s * 2.2, -1.95, .12) @ turn(-s * 6, "Z") @ turn(12, "X") @ FRONT
        armor(three, [Vector((.1, 0, .06)), Vector((-1.0, 0, .1)), Vector((-2.0, 0, .06))], [.3, .36, .3], .3, dark, "graphite", at=at)
        armor(three, [Vector((0, 0, .22)), Vector((-1.0, 0, .26)), Vector((-1.9, 0, .22))], [.13, .13, .13], .08, lit, "glow-violet", fold=.05, at=at)
        armor(three, [Vector((-.55, 0, .3)), Vector((-1.0, 0, .5)), Vector((-1.7, 0, .56))], [.05, .34, .26], .24, lambda t: pearl(.5 + .5 * t), "pearl", at=at)
    return b, two, three


def shooter_foundry():
    """One heavy barrel lying in an open cradle, half built, with a pearl hoop over it."""
    b = Piece("robot-shooter-foundry")
    lie = move(0, 0, 0) @ turn(-38, "Z")  # local X runs along the barrel, towards the lane and the enemy
    b.rings([[lie @ Vector((x, y, z)) for x, y in ((-2.0, -.75), (-1.7, -1.05), (1.7, -1.05), (2.0, -.75), (2.0, .75), (1.7, 1.05), (-1.7, 1.05), (-2.0, .75))]
             for z in (0, .22)] + [[lie @ Vector((x * .94, y * .9, .32)) for x, y in ((-2.0, -.75), (-1.7, -1.05), (1.7, -1.05), (2.0, -.75), (2.0, .75), (1.7, 1.05), (-1.7, 1.05), (-2.0, .75))]],
            [dark(.2), dark(.6), dark(.8)], "graphite")
    for x in (-1.25, 1.2):  # two painted clamps hold it up
        for s in (0, 180):
            armor(b, [Vector((1.0, 0, .2)), Vector((1.02, 0, .75)), Vector((.66, 0, 1.2))], [.3, .3, .2], .24, paint, "paint", at=lie @ move(x, 0, 0) @ turn(90 + s, "Z"))
    axis = lie @ move(0, 0, 1.15)
    along = axis @ turn(90, "Y")
    b.revolve([(.001, -2.1), (.4, -2.1), (.5, -1.95), (.44, .4), (.36, 2.0), (.42, 2.05), (.42, 2.35), (.24, 2.35), (.22, 2.1), (.001, 2.1)], "#34324A", "graphite", segments=12, at=along)
    # three plates are on, the front ones are still missing
    for a in (0, 82, -82):
        armor(b, [Vector((.3, 0, .58)), Vector((-.6, 0, .72)), Vector((-1.5, 0, .72)), Vector((-2.15, 0, .5))], [.36, .52, .54, .34], .2,
              lambda t: pearl(.6 + .4 * math.sin(math.pi * t)), "pearl", at=axis @ turn(a, "X"))
    armor(b, [Vector((2.2, 0, .46)), Vector((1.85, 0, .54)), Vector((1.4, 0, .52))], [.3, .36, .28], .16, lambda t: pearl(.9), "pearl", at=axis)
    hoop = lie @ move(.72, 0, .1) @ turn(90, "Z")
    armor(b, arch(1.62, 2.35, 7), [.3, .36, .42, .46, .42, .36, .3], .3, both(pearl), "pearl", fold=.3, steps=3, at=hoop)
    armor(b, arch(1.4, 2.06, 7, .5), [.1, .12, .12, .1], .08, lit, "glow-violet", fold=.05, steps=3, at=hoop @ turn(180, "Z") @ Matrix.Scale(1, 4))
    # one more hoop for each level, so the level can be counted
    more = []
    for level, x, size in ((2, -.35, 1.06), (3, -1.42, 1.12)):
        extra = Piece(f"{b.name}-{level}")
        at = lie @ move(x, 0, .1) @ turn(90, "Z")
        armor(extra, arch(1.62 * size, 2.35 * size, 7), [.3, .36, .42, .46, .42, .36, .3], .3, both(pearl), "pearl", fold=.3, steps=3, at=at)
        more.append(extra)
    return b, *more


def giant_foundry():
    """One huge fist on its dock, as big as the building, with the heart set in the back of the hand."""
    b = Piece("robot-giant-foundry")
    plinth(b, [(2.1, 0), (2.05, .2), (1.75, .42), (1.7, .5)], 8, .85)
    b.rings([[Vector((rx * math.cos(TAU * (i + .5) / 10), y, 1.35 + rz * math.sin(TAU * (i + .5) / 10))) for i in range(10)]
             for y, rx, rz in ((-1.35, .85, .5), (-1.2, 1.1, .72), (-.2, 1.15, .8), (.15, .85, .66), (.4, .8, .62), (1.5, 1.0, .8), (1.75, .8, .6))],
            [dark(.5), dark(.7), dark(.8), dark(.5), dark(.5), dark(.7), dark(.4)], "graphite")
    # four fingers folded over the front, thick and clearly apart
    for k in range(4):
        x, big = (k - 1.5) * .6, (.94, 1.05, 1.0, .86)[k]
        armor(b, [Vector((.95, 0, .55)), Vector((1.55, 0, .75)), Vector((1.72 * big, 0, 1.35)), Vector((1.5 * big, 0, 1.95)), Vector((.8, 0, 2.2 * big ** .5))],
              [.2, .27, .29, .29, .24], .34, lambda t: pearl(.15 + .85 * t), "pearl", fold=.3, at=move(x, 0, 0) @ FRONT)
    # the thumb, tucked along the near side
    armor(b, [Vector((1.2, 0, .5)), Vector((1.52, 0, 1.0)), Vector((1.3, 0, 1.6))], [.4, .62, .44], .3, pearl, "pearl", at=move(0, -.7, 0) @ turn(180, "Z"))
    armor(b, [Vector((1.2, 0, .6)), Vector((1.46, 0, 1.1)), Vector((1.2, 0, 1.75))], [.5, .66, .5], .26, pearl, "pearl", at=move(0, -.55, 0))
    # back of the hand: a round seat for the heart
    seat = move(0, -.32, 2.02) @ turn(6, "X")
    b.revolve([(.42, -.1), (.86, -.12), (1.0, .06), (.9, .26), (.56, .3), (.44, .16)], "#F4F0F4", "pearl", segments=20, at=seat)
    b.revolve([(.001, -.05), (.46, -.05), (.46, .1), (.001, .1)], "#23212F", "graphite", segments=16, at=seat)
    orb(b, seat @ Vector((0, 0, .16)), .4, (-.2, -.62, .74))
    # wrist in paint, then the open forearm plates
    b.revolve([(.7, -.22), (1.0, -.22), (1.06, -.1), (1.06, .1), (1.0, .22), (.7, .22)], "#D9601F", "paint", segments=24, squash=.86, at=move(0, .5, 1.35) @ turn(90, "X"))
    for a in (-62, 0, 62):
        armor(b, [Vector((-.85, 0, .82)), Vector((-1.4, 0, 1.0)), Vector((-1.95, 0, .86))], [.4, .54, .38], .24, lambda t: pearl(.8), "pearl", at=move(0, 0, 1.35) @ turn(a, "Y") @ FRONT)
    # level 2: a great guard blade on each side of the wrist
    two = Piece(f"{b.name}-2")
    for s in (0, 180):
        armor(two, [Vector((1.5, 0, .35)), Vector((2.05, 0, 1.0)), Vector((2.15, 0, 1.9)), Vector((1.75, 0, 2.75))], [.55, .85, .75, .3], .3, pearl, "pearl", at=move(0, .75, 0) @ turn(s, "Z"))
    # level 3: a hoop over the forearm
    three = Piece(f"{b.name}-3")
    armor(three, arch(1.75, 3.0, 7), [.3, .4, .46, .5, .46, .4, .3], .32, both(pearl), "pearl", fold=.3, steps=3, at=move(0, 1.72, 0))
    armor(three, arch(1.5, 2.7, 7, .4), [.12, .2, .2, .12], .14, both(paint), "paint", fold=.3, steps=3, at=move(0, 1.32, 0))
    return b, two, three


def harvester():
    """A low ring of mirrors that throws the daylight onto one bead."""
    b = Piece("robot-harvester")
    plinth(b, [(1.15, 0), (1.1, .1), (.6, .24), (.4, .4), (.5, .55)])
    count = 6
    for i in range(count):
        middle = TAU * (i + .5) / count
        a0, a1 = middle - math.pi / count + .06, middle + math.pi / count - .06
        b.revolve([(.72, .3), (.78, .4), (1.72, .84), (1.8, .76), (1.72, .64), (.8, .24)], "#5A5490", "graphite", a0, a1, 4, chamfer=.03)
        b.revolve([(1.66, .74), (1.74, .92), (1.94, .92), (2.02, .74), (1.88, .58)], "#EAE7EF", "pearl", a0 - .02, a1 + .02, 4, chamfer=.05)
    b.revolve([(.34, .5), (.6, .5), (.66, .62), (.56, .74), (.38, .7)], "#D9601F", "paint", segments=20)
    orb(b, Vector((0, 0, .8)), .4, (-.2, -.62, .74))
    # harvesters stand between the camera and the fight, so even at level 3 (drawn at 1.1) they stay under 1.2 m
    b.meshes = [([Vector((p.x, p.y, p.z * .9)) for p in v], *rest) for v, *rest in b.meshes]
    # three more mirrors for each level, set outside the ring
    more = []
    for level in (2, 3):
        extra = Piece(f"{b.name}-{level}")
        for i in range(3):
            middle = TAU * (i + (.25 if level == 2 else .75)) / 3
            a0, a1 = middle - .36, middle + .36
            extra.revolve([(2.02, .5), (2.08, .62), (2.6, .86), (2.66, .76), (2.6, .66), (2.1, .42)], "#5A5490", "graphite", a0, a1, 3, chamfer=.03)
            extra.revolve([(2.54, .78), (2.6, .98), (2.76, .98), (2.82, .78), (2.7, .6)], "#D9601F", "paint", a0 - .02, a1 + .02, 3, chamfer=.05)
        extra.meshes = [([Vector((p.x, p.y, p.z * .9)) for p in v], *rest) for v, *rest in extra.meshes]
        more.append(extra)
    return b, *more


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = materials()
    objects = [build(piece, made) for make in (tank_foundry, runner_foundry, shooter_foundry, giant_foundry, harvester) for piece in make()]
    if "--blend" in sys.argv:  # one column for each building, one row for each level
        c = bpy.data.collections.new("robot-buildings")
        for o in objects:
            c.objects.link(o)
        bpy.data.libraries.write(sys.argv[sys.argv.index("--blend") + 1], {c}, fake_user=True)
    for o in objects:
        for other in objects:
            other.hide_render = other is not o
        export(os.path.join(CONTENT, o.name, o.name + ".glb"), "building")


if __name__ == "__main__":
    main()
