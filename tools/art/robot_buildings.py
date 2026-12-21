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
from bases import CONTENT, TAU, Piece, armor, build, materials, polar, ramp, rgb, shade  # noqa: E402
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
    return b, Vector((0, -2.5, 1.3)), "#8A78F0", 1.2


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
    return b, Vector((0, -.8, 1.1)), "#8A78F0", 1.6


def shooter_foundry():
    """One heavy barrel on a turning mount, raised towards the enemy."""
    b = Piece("robot-shooter-foundry")
    plinth(b, [(1.35, 0), (1.32, .12), (.95, .34), (.72, .7), (.8, 1.05), (.95, 1.2)])
    for a in (-90, 30, 150):
        armor(b, [Vector((2.05, 0, .08)), Vector((1.5, 0, .5)), Vector((.95, 0, .95))], [.36, .54, .4], .24, pearl, "pearl", at=turn(a, "Z"))
    aim = move(-.15, 0, 1.75) @ turn(-22, "Z") @ turn(-32, "Y")
    # the mount: a drum across the barrel, with painted caps like Sunhold's joints
    drum = aim @ turn(90, "X")
    b.disc(.66, 1.5, "#4A4862", "graphite", drum, 20, .08)
    for s in (0, 180):
        b.revolve([(.001, 0), (.62, 0), (.66, .06), (.58, .2), (.26, .27), (.001, .27)], "#D9601F", "paint", segments=20, at=drum @ turn(s, "X") @ move(0, 0, .72))
    along = aim @ turn(90, "Y")
    b.revolve([(.001, -1.5), (.42, -1.5), (.5, -1.3), (.44, .6), (.34, 2.2), (.36, 2.5), (.24, 2.5), (.2, 2.3), (.001, 2.3)], "#34324A", "graphite", segments=12, at=along)
    b.disc(.22, .08, "#8A78F0", "glow-violet", along @ move(0, 0, 2.4), 12, .02)
    for a, k in ((0, 1), (78, .85), (-78, .85)):
        ride = aim @ turn(a, "X")
        armor(b, [Vector((1.05, 0, .46)), Vector((0, 0, .66)), Vector((-1.0, 0, .66)), Vector((-1.75, 0, .5))], [.3 * k, .46 * k, .52 * k, .3 * k], .2, lambda t: pearl(.55 + .45 * math.sin(math.pi * t)), "pearl", at=ride)
        armor(b, [Vector((2.35, 0, .38)), Vector((1.8, 0, .5)), Vector((1.2, 0, .52))], [.3 * k, .36 * k, .3 * k], .18, lambda t: pearl(.9), "pearl", at=ride)
    return b, Vector((2.0, -.7, 3.0)), "#8A78F0", 1.0


def giant_foundry():
    """A giant half risen from its dock, leaning on both fists."""
    b = Piece("robot-giant-foundry")
    plinth(b, [(1.8, 0), (1.76, .16), (1.4, .36), (1.3, .38)], 8, .85)
    b.revolve([(1.2, .3), (1.52, .3), (1.56, .5), (1.42, .62), (1.2, .55)], "#D9601F", "paint", segments=32, squash=.85)
    # body: narrow waist in the dock, broad chest
    b.rings([[Vector((rx * math.cos(TAU * (i + .5) / 10), .15 - lean + ry * math.sin(TAU * (i + .5) / 10), z)) for i in range(10)]
             for rx, ry, z, lean in ((.75, .6, .4, 0), (.7, .55, .9, 0), (1.15, .85, 1.5, .1), (1.4, .95, 2.1, .18), (.9, .6, 2.55, .2), (.4, .35, 2.65, .2))],
            [dark(k / 5) for k in range(6)], "graphite")
    for s in (-1, 1):
        flip = Matrix.Scale(s, 4, (1, 0, 0))
        b.tube([flip @ Vector(p) for p in ((1.0, .05, 2.2), (1.85, 0, 1.95), (2.15, -.55, 1.2), (2.0, -1.1, .6))], [.36, .32, .3, .34], "#34324A", "graphite", 10, 4)
        spin = 0 if s > 0 else 180
        # shoulder: the biggest shape of the building
        armor(b, [Vector((2.2, 0, 1.55)), Vector((2.3, 0, 2.2)), Vector((1.85, 0, 2.85)), Vector((1.0, 0, 3.05))], [.66, .98, .98, .62], .34, pearl, "pearl", at=turn(spin, "Z"))
        # forearm and fist, planted by the lane
        arm = move(s * 2.05, -1.0, 0) @ FRONT
        armor(b, [Vector((.42, 0, .62)), Vector((.36, 0, 1.1)), Vector((.05, 0, 1.6))], [.44, .46, .3], .22, pearl, "pearl", at=arm)
        b.rings([[move(s * 2.05, -1.2, 0) @ Vector((w * x, .46 * y, z)) for x, y in ((-1, -.6), (-.6, -1), (.6, -1), (1, -.6), (1, .6), (.6, 1), (-.6, 1), (-1, .6))]
                 for w, z in ((.42, 0), (.5, .1), (.5, .42), (.4, .54))], [dark(.3), dark(.6), dark(1), dark(1)], "graphite")
    # chest: two plates that leave the heart open, and a low head between the shoulders
    for s in (-1, 1):
        armor(b, [Vector((.78, 0, 1.0)), Vector((1.02, 0, 1.6)), Vector((.98, 0, 2.15)), Vector((.5, 0, 2.6))], [.26, .42, .42, .28], .22, pearl, "pearl", at=move(s * .74, 0, 0) @ turn(s * 16, "Z") @ FRONT)
    orb(b, Vector((0, -.9, 1.85)), .36, (-.2, -.75, .62))
    armor(b, [Vector((.98, 0, 2.5)), Vector((.98, 0, 2.72)), Vector((.7, 0, 2.95)), Vector((.2, 0, 2.95))], [.3, .4, .42, .3], .2, pearl, "pearl", at=FRONT)
    armor(b, [Vector((1.09, 0, 2.55)), Vector((1.09, 0, 2.68))], [.26, .28], .07, lit, "glow-violet", fold=.05, at=FRONT)
    return b, Vector((0, -1.25, 1.85)), "#FF9A2E", 1.5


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
    return b, Vector((0, 0, .77)), "#FF9A2E", 2.0


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = materials()
    objects = []
    for piece, light, color, reach in (f() for f in (tank_foundry, runner_foundry, shooter_foundry, giant_foundry, harvester)):
        shade([piece], [piece], light, color, reach)
        objects.append(build(piece, made))
    if "--blend" in sys.argv:
        c = bpy.data.collections.new("robot-buildings")
        for i, o in enumerate(objects):
            c.objects.link(o)
            o.location.x, o.rotation_euler.z = (i - 2) * 6.5, .35
        bpy.data.libraries.write(sys.argv[sys.argv.index("--blend") + 1], {c}, fake_user=True)
    for o in objects:
        for other in objects:
            other.hide_render = other is not o
        o.location, o.rotation_euler = (0, 0, 0), (0, 0, 0)
        export(os.path.join(CONTENT, o.name, o.name + ".glb"))


if __name__ == "__main__":
    main()
