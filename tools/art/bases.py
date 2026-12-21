"""Builds both sides' cores and their three shields, and exports the game models.

    python tools/art/bases.py                 # needs `pip install bpy==5.3.1 numpy`
    python tools/art/bases.py --blend DIR     # also saves DIR/landmark-<side>.blend for the shared art scene

Metres, Z up, facing -Y. All colour is vertex colour with soft shade baked in, over a few flat
materials. The only pictures are two small glow maps.
"""

import math
import os
import random
import sys

import bpy  # first, because it brings bmesh and mathutils
import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402

CONTENT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "modules", "bases", "content")
TAU = math.tau
PEARL, GRAPHITE, STEEL, ORANGE = "#EAE7EF", "#23242F", "#5B5E70", "#D9601F"
JADE, JADE_DEEP, JADE_LIGHT, PLUM, PLUM_LIGHT, LIME, PINK = (
    "#3FA35F", "#1C6A48", "#7CC45C", "#4A2A3C", "#7A4660", "#CBE06A", "#FF4FA8")

# Roughness and glow of each material. Colour comes from the vertices.
SURFACES = {"pearl": .28, "paint": .42, "graphite": .5, "leaf": .45, "wood": .7}
GLOWS = {"glow-sun": 1.25, "glow-seed": 1.9, "glow-violet": 2.2, "glow-nectar": 1.35}

# Where the hearts are. src/modules/bases/layout.ts repeats these for effects.
SUN, SUN_RADIUS, SUN_TILT = Vector((0, 0, 3.02)), .8, math.radians(36)
COIL, SEED_RADIUS, LEAN = Vector((-.35, 0, 2.42)), .46, .3
NATURE_SCALE = .91


def rgb(color):
    c = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return Vector([x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c])


def ramp(stops, t):
    """Colour at t along [(position, colour), ...]."""
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if t <= b:
            return rgb(ca).lerp(rgb(cb), max(0, (t - a) / (b - a)))
    return rgb(stops[-1][1])


# ---------------------------------------------------------------- shapes
class Piece:
    """One exported model: a list of (vertices, faces, colours, material, uvs)."""

    def __init__(self, name):
        self.name, self.meshes = name, []

    def add(self, verts, faces, color, material, at=None, uvs=None):
        verts = [Vector(v) for v in verts]
        if at:
            verts = [at @ v for v in verts]
        colors = color if isinstance(color, list) else [rgb(color)] * len(verts)
        self.meshes.append((verts, faces, colors, material, uvs))

    def rings(self, rings, color, material, at=None, caps=True, closed=False):
        """Skins equal rings of points. `color` may be one colour per ring."""
        n, m = len(rings[0]), len(rings)
        faces = [(i * n + q, i * n + (q + 1) % n, (i + 1) % m * n + (q + 1) % n, (i + 1) % m * n + q)
                 for i in range(m if closed else m - 1) for q in range(n)]
        if caps and not closed:
            faces += [tuple(range(n - 1, -1, -1)), tuple(range((m - 1) * n, m * n))]
        if isinstance(color, list):
            color = [c for c in color for _ in range(n)] if len(color) == m else color
        self.add([p for r in rings for p in r], faces, color, material, at)

    def tube(self, points, radii, color, material, sides=10, steps=5, flat=1.0, at=None):
        self.rings(*tube_rings(points, radii, sides, steps, flat), color, material, at)

    def revolve(self, profile, color, material, a0=0.0, a1=TAU, segments=32, squash=1.0, at=None, chamfer=.0):
        """Turns a closed (radius, height) outline about Z. Arcs get chamfered ends."""
        full = abs(a1 - a0 - TAU) < 1e-6
        mid = Vector((sum(p[0] for p in profile) / len(profile), sum(p[1] for p in profile) / len(profile)))
        turns = [a0 + (a1 - a0) * i / segments for i in range(segments + (0 if full else 1))]
        shape = [(a, 1.0) for a in turns]
        if not full and chamfer:
            shape = [(a0, .8), (a0 + chamfer, 1.0)] + shape[1:-1] + [(a1 - chamfer, 1.0), (a1, .8)]
        rings = []
        for a, k in shape:
            outline = [mid + (Vector(p) - mid) * k for p in profile]
            rings.append([(r * math.cos(a), r * math.sin(a) * squash, z) for r, z in outline])
        self.rings(rings, color, material, at, closed=full)

    def disc(self, radius, width, color, material, at, sides=20, bevel=.04):
        """A short bevelled cylinder about local Z."""
        self.revolve([(.001, -width / 2), (radius - bevel, -width / 2), (radius, -width / 2 + bevel),
                      (radius, width / 2 - bevel), (radius - bevel, width / 2), (.001, width / 2)],
                     color, material, segments=sides, at=at)

    def lens(self, spine, sides, normals, widths, thickness, cup, paint, material, half=2, at=None):
        """A curved plate with thin edges: every leaf and every pearl plate.

        `paint(t, s)` gives the colour at t along the plate and s from -1 to 1 across it.
        """
        rings, colors = [], []
        for i, (c, side, up, w) in enumerate(zip(spine, sides, normals, widths)):
            across = [j / half for j in range(-half, half + 1)]
            thick = thickness * min(1, w / max(widths) * 1.5)
            top = [c + side * (s * w) + up * (cup * abs(s) ** 1.3 * w + thick * (1 - abs(s))) for s in across]
            under = [c + side * (s * w) + up * (cup * abs(s) ** 1.3 * w - thick * (1 - abs(s))) for s in across[-2:0:-1]]
            rings.append(top + under)
            t = i / (len(spine) - 1)
            colors += [paint(t, s) for s in across] + [paint(t, s) * .6 for s in across[-2:0:-1]]
        self.rings(rings, colors, material, at)

    def leaf(self, length, width, at, tilt=0.0, curl=1.0, cup=.25, thickness=.03, rows=7, stops=None, rim=None, half=2, point=.75):
        """Grows along local X with local Z up."""
        spine, sides, normals, widths = [], [], [], []
        p = Vector((0, 0, 0))
        for i in range(rows + 1):
            t = i / rows
            a = tilt + curl * t
            if i:
                p = p + Vector((math.cos(a), 0, math.sin(a))) * length / rows
            spine.append(p)
            sides.append(Vector((0, 1, 0)))
            normals.append(Vector((-math.sin(a), 0, math.cos(a))))
            widths.append(max(width * max(.45 * (1 - t) ** 2, math.sin(math.pi * t ** point) ** .9), width * .03))
        stops = stops or [(0, JADE_DEEP), (.4, JADE), (.78, JADE_LIGHT), (1, LIME)]

        def paint(t, s):
            c = ramp(stops, t)
            if rim and abs(s) == 1:
                return rgb(rim)
            return c.lerp(rgb(LIME), .3 if s == 0 else 0)
        self.lens(spine, sides, normals, widths, thickness, cup, paint, "leaf", half, at)


def tube_rings(points, radii, sides=10, steps=5, flat=1.0):
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    path = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(steps):
            t = j / steps
            path.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    path.append(p[-2])
    rings, u = [], None
    for i, c in enumerate(path):
        z = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        u = u or (Vector((0, 1, 0)) if abs(z.y) < .9 else Vector((1, 0, 0)))
        u = (u - z * u.dot(z)).normalized()
        k = i / (len(path) - 1) * (len(radii) - 1)
        j = min(int(k), len(radii) - 2)
        f = (k - j) ** 2 * (3 - 2 * (k - j))
        r = radii[j] * (1 - f) + radii[j + 1] * f
        w = z.cross(u)
        rings.append([c + u * (math.cos(TAU * q / sides) * r) + w * (math.sin(TAU * q / sides) * r * flat) for q in range(sides)])
    return (rings,)


def frame(origin, x, up):
    """A matrix whose local X points along `x` and local Z near `up`."""
    x = Vector(x).normalized()
    z = (Vector(up) - x * Vector(up).dot(x)).normalized()
    m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
    m.translation = Vector(origin)
    return m


# ---------------------------------------------------------------- robots: assembled
def polar(radius, turn, z):
    return Vector((radius * math.cos(turn), radius * math.sin(turn), z))


def armor(piece, path, widths, depth, paint, material, fold=.38, steps=4, at=None):
    """A folded slab along a path in the local XZ plane: one flat face, two bevelled flanks, blunt ends.

    This is the robots' basic shape. It is always one of several with a clear gap between them.
    """
    (rings,) = tube_rings(path, [1, 1], 4, steps)
    spine = [sum(q, Vector()) / 4 for q in rings]
    m, y = len(spine), Vector((0, 1, 0))
    out_rings, colors = [], []
    for i in range(m):
        along = (spine[min(i + 1, m - 1)] - spine[max(i - 1, 0)]).normalized()
        out = y.cross(along)
        k = i / (m - 1) * (len(widths) - 1)
        j = min(int(k), len(widths) - 2)
        w = widths[j] + (widths[j + 1] - widths[j]) * (k - j)
        d = depth * (.62 if i in (0, m - 1) else 1)  # blunt, bevelled ends
        w *= .9 if i in (0, m - 1) else 1
        section = [(-1, -fold * w - d * .35), (-.97, -fold * w), (-.6, -.03), (-.54, 0), (.54, 0), (.6, -.03), (.97, -fold * w), (1, -fold * w - d * .35),
                   (.9, -fold * w - d * .8), (.5, -d), (-.5, -d), (-.9, -fold * w - d * .8)]
        out_rings.append([spine[i] + y * (s * w) + out * (h + d * .5) for s, h in section])
        colors += [paint(i / (m - 1))] * 8 + [paint(i / (m - 1)).lerp(rgb("#3A3658"), .8)] * 4
    piece.rings(out_rings, colors, material, at)


# Arms stand on the enemy side, at the back and on the far side. The camera's side stays open. The back one is the tallest.
ARMS = ((0, 1.0), (TAU / 4, 1.13), (TAU / 2, 1.0))


def robot_core():
    core = Piece("robot-base")

    def pearl(t, s):
        return ramp([(0, "#8F86C4"), (.35, "#D9D4EC"), (1, "#F6F2F4")], t)
    # one waisted pedestal: spreads into the ground, pinches, opens into a bowl
    profile = [(1.75, 0), (1.72, .1), (1.3, .3), (.98, .62), (.88, .92), (.98, 1.16), (1.26, 1.36), (1.4, 1.43)]
    turns = 8
    core.rings([[polar(q, TAU * (i + .5) / turns, z) for i in range(turns)] for q, z in profile],
               [ramp([(0, "#15131F"), (1, "#3A3850")], z / 1.43) for _, z in profile], "graphite")
    # the bowl's lip: eight straight blocks with gaps, then the pool of embers under the sun
    for i in range(8):
        middle = TAU * (i + .5) / 8
        block = [(1.2, 1.32), (1.42, 1.27), (1.62, 1.4), (1.66, 1.58), (1.56, 1.72), (1.3, 1.72), (1.17, 1.58)]
        core.revolve(block, PEARL, "pearl", middle - .365, middle + .365, 2, chamfer=.05)
    rows = [(1.24, 1.56, 0), (.95, 1.5, .1), (.5, 1.48, .4), (.001, 1.5, .8)]
    core.add([polar(q, TAU * i / 24, z) for q, z, _ in rows for i in range(24)],
             [(j * 24 + i, j * 24 + (i + 1) % 24, (j + 1) * 24 + (i + 1) % 24, (j + 1) * 24 + i) for j in range(3) for i in range(24)],
             ORANGE, "glow-sun", uvs=[(.98 - .8 * u, .75) for _, _, u in rows for i in range(24)])
    # planted feet: a stout one under each arm, a short one at the front with the painted keystone
    for turn, size in ((0, 1), (TAU / 4, .84), (TAU / 2, 1), (-TAU / 4, .8)):
        at = Matrix.Rotation(turn, 4, "Z")
        armor(core, [(.92, 0, 1.16), (1.3, 0, .98), (1.95 * size, 0, .62), (2.72 * size, 0, .1)][::-1],
              [.4, .62, .56, .34], .24, lambda t: ramp([(0, "#9B92CC"), (.5, "#DEDAEE"), (1, "#F2EFF4")], t), "pearl", at=at)
    front = Matrix.Rotation(-TAU / 4, 4, "Z")
    armor(core, [(1.78, 0, 1.0), (1.8, 0, 1.3), (1.7, 0, 1.66)], [.2, .34, .42], .16,
          lambda t: ramp([(0, "#A33C12"), (1, "#F07A2C")], t), "paint", at=front)
    for turn, size in ARMS:
        robot_arm(core, Matrix.Rotation(turn, 4, "Z"), size)
    # the sun's still centre: brightest where it faces the camera, richest at its edge
    camera = Vector((-.26, -.62, .74)).normalized()
    ball = [[SUN + polar(SUN_RADIUS * math.sin(math.pi * j / 14), TAU * i / 26, -SUN_RADIUS * math.cos(math.pi * j / 14)) for i in range(26)] for j in range(1, 14)]
    points = [p for ring in ball for p in ring]
    n = 26
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(12) for i in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range(12 * n, 13 * n))]
    core.add(points, faces, ORANGE, "glow-sun", uvs=[(min(.98, max(.02, (p - SUN).normalized().dot(camera))), .25) for p in points])
    return core


def arm_path(size):
    """From the foot, out, up and over the sun, with the tip flicked back out."""
    def high(z):
        return 1.0 + (z - 1.0) * size
    return [Vector((1.3, 0, .72)), Vector((1.86, 0, 1.35)), Vector((2.06, 0, 2.3)), Vector((1.72, 0, 3.35)), Vector((1.08, 0, high(4.0)))]


def robot_arm(core, turn, size):
    """What stays when the shield is gone: a dark, lean arm with one painted joint and a claw."""
    path = arm_path(size)
    core.tube([p + Vector((-.06, 0, 0)) for p in path], [.36, .29, .25, .2, .03], "#34324A", "graphite", 10, 5, 1.25, at=turn)
    joint = path[1] + Vector((-.06, 0, .06))
    axis = turn @ Matrix.Translation(joint) @ Matrix.Rotation(TAU / 4, 4, "X")
    core.disc(.4, 1.0, "#4A4862", "graphite", axis, 18, .06)
    for s in (-1, 1):
        core.revolve([(.001, .0), (.4, .0), (.44, .06), (.38, .16), (.16, .22), (.001, .22)], ORANGE, "paint", segments=20,
                     at=axis @ Matrix.Translation((0, 0, s * .4)) @ Matrix.Rotation(0 if s > 0 else math.pi, 4, "X"))


def robot_shield(number, turn, size):
    """A great pearl blade that rides on the arm's back. Without it the outline loses a horn."""
    shield = Piece(f"robot-shield-{number}")

    def high(z):
        return 1.0 + (z - 1.0) * size
    def blade(t):
        """The line of the arm's back, from root to tip."""
        line = [Vector((1.95, 0, .86)), Vector((2.42, 0, 1.45)), Vector((2.52, 0, 2.35)), Vector((2.14, 0, 3.35)), Vector((1.4, 0, high(4.12)))]
        k = t * 4
        j = min(int(k), 3)
        return line[j].lerp(line[j + 1], k - j)

    def pearl(t):
        return ramp([(0, "#A79FD6"), (.4, "#E4E0F0"), (1, "#FCF8F6")], t)
    # three slabs, small to large to medium, each overlapping the gap below it
    armor(shield, [blade(.02), blade(.12), blade(.24)], [.3, .5], .2, lambda t: ramp([(0, "#A33C12"), (1, "#F07A2C")], t), "paint", at=turn)
    armor(shield, [blade(.25) + Vector((.1, 0, 0)), blade(.42) + Vector((.14, 0, 0)), blade(.56) + Vector((.12, 0, 0)), blade(.7) + Vector((.07, 0, .02))],
          [.58, .82, .78, .6], .24, pearl, "pearl", at=turn)
    armor(shield, [blade(.74), blade(.87) + Vector((.05, 0, .04)), blade(1) + Vector((-.02, 0, .1))], [.56, .4, .14], .2,
          lambda t: pearl(.6 + .4 * t), "pearl", at=turn)
    armor(shield, [blade(.36) + Vector((.27, 0, 0)), blade(.48) + Vector((.29, 0, 0)), blade(.6) + Vector((.24, 0, 0))], [.05, .11, .05], .06,
          lambda t: rgb("#8A78F0"), "glow-violet", fold=.1, at=turn)
    return shield


def ribbon(piece, points, outs, widths, thickness, start=0.0, material="glow-sun"):
    m, half = len(points), 2
    rings, uvs = [], []
    for i in range(m):
        along = (points[min(i + 1, m - 1)] - points[max(i - 1, 0)]).normalized()
        out = (outs[i] - along * outs[i].dot(along)).normalized()
        side = along.cross(out)
        across = [j / half for j in range(-half, half + 1)]
        thick = thickness * min(1, widths[i] / max(widths) * 1.6)
        top = [points[i] + side * (s * widths[i]) + out * (thick * (1 - s * s)) for s in across]
        under = [points[i] + side * (s * widths[i]) - out * (thick * .6 * (1 - s * s)) for s in across[-2:0:-1]]
        rings += top + under
        t = start + (.8 - start) * i / (m - 1)
        uvs += [(min(.98, max(.02, t + .22 * abs(s))), .75) for s in across] + [(.85, .75)] * len(under)
    n = 4 * half
    faces = [(i * n + q, i * n + (q + 1) % n, (i + 1) * n + (q + 1) % n, (i + 1) * n + q) for i in range(m - 1) for q in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range((m - 1) * n, m * n))]
    piece.add(rings, faces, ORANGE, material, uvs=uvs)


def robot_sun():
    """The moving part of the sun. Its origin is the sun's centre, so the game can turn it."""
    sun = Piece("robot-sun")

    # one ring of flames, big and small in turn, all bent the same way. The game tips it towards the camera.
    count = 12
    for k in range(count):
        turn, size = TAU * k / count, (1, .55, .8, .55)[k % 4]
        points, outs, widths = [], [], []
        for i in range(12):
            t = i / 11
            a = turn + (.55 + .5 * size) * t
            points.append(polar(SUN_RADIUS * .92 + .72 * size * t ** 1.2, a, .1 * size * math.sin(math.pi * t)))
            outs.append(Vector((0, 0, 1)))
            widths.append(max(.01, (.1 + .19 * size) * (1 - t) ** .8 * (.7 + .6 * math.sin(math.pi * t))))
        ribbon(sun, points, outs, widths, .08)
    return sun


# ---------------------------------------------------------------- nature: grown
def lean(v):
    """Tips the coil back so that it faces the camera above."""
    return Vector((v[0], v[1] + LEAN * max(0, v[2] - .9), v[2]))


def fern_spine():
    points = [Vector((1.0, .1, .1)), Vector((.98, .06, .8)), Vector((1.1, .02, 1.6))]
    radii = [.7, .6, .57]
    for i in range(25):
        t = i / 24
        a = -.2 + t * TAU * 1.2
        r = .92 * (1 - t) ** .85 + .72
        points.append(COIL + Vector((r * math.cos(a), -.34 * t, r * math.sin(a))))
        radii.append(.5 * (1 - t) ** .95 + .07)
    return [lean(p) for p in points], radii


def fused(meshes, voxel, triangles):
    """Melts overlapping shapes into one skin, then thins it out."""
    bm = bmesh.new()
    for verts, faces in meshes:
        made = [bm.verts.new(v) for v in verts]
        for f in faces:
            bm.faces.new([made[i] for i in f])
    me = bpy.data.meshes.new("fused")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("fused", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size = "VOXEL", voxel
    m = o.modifiers.new("s", "SMOOTH")
    m.iterations, m.factor = 4, .5
    count = len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons) * 2
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = min(1, triangles / count)
    done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    faces = {frozenset(f.vertices): tuple(f.vertices) for f in done.polygons}  # thinning can leave doubles
    out = [v.co.copy() for v in done.vertices], list(faces.values())
    bpy.data.objects.remove(o)
    return out


def nature_core():
    core, rnd = Piece("nature-base"), random.Random(7)
    points, radii = fern_spine()
    bark = Piece("roots")
    bark.tube(points[:4], [1.05, .62, .47, .42], PLUM, "wood", 16, 6)
    foot = Vector((1.0, .1, 0))
    for i, (angle, length) in enumerate(((-2.95, 2.6), (-2.4, 2.1), (-1.85, 1.75), (-1.3, 1.85), (-.75, 1.65), (-.15, 1.85), (.7, 1.7), (1.7, 1.7), (2.55, 2.2))):
        bend, thick = .13 * (-1) ** i, .21 + .05 * (i % 3)

        def at(r, a, z):
            return foot + Vector((r * math.cos(a), r * math.sin(a), z))
        bark.tube([at(.1, angle, 1.25), at(.42, angle, .8), at(.75, angle + bend * .2, .42), at(length * .62, angle + bend, .24),
                   at(length * .82, angle + bend * .5, .12), at(length, angle + bend * 1.1, -.08)],
                  [thick * 1.3, thick * 1.35, thick * 1.1, thick * .75, thick * .42, thick * .08], PLUM, "wood", 12, 4)
        if i in (0, 3, 6):
            bark.tube([at(length * .55, angle + bend, .22), at(length * .75, angle + bend - .35, .12), at(length * .9, angle + bend - .6, -.06)],
                      [thick * .5, thick * .35, .04], PLUM, "wood", 8, 4)
    verts, faces = fused([(m[0], m[1]) for m in bark.meshes], .045, 3600)
    tint = [ramp([(0, PLUM), (.55, PLUM_LIGHT), (1.15, JADE_DEEP), (1.7, JADE)], v.z) * (.92 + .3 * noise.noise(v * 2.2)) for v in verts]
    core.add(verts, faces, tint, "wood")

    # the coil
    (rings,) = tube_rings(points[1:], radii[1:], 14, 3)
    m = len(rings)
    middle = [sum(r, Vector()) / len(r) for r in rings]
    skin = []
    for i, ring in enumerate(rings):  # deep jade back, pale belly on the inside of the curl
        inward = (lean(COIL) - middle[i]).normalized()
        for p in ring:
            belly = min(1, max(0, 2.6 * (p - middle[i]).normalized().dot(inward) - 1.1)) * min(1, max(0, (i - 6) / 8))
            skin.append(ramp([(0, JADE_DEEP), (.3, JADE), (1, JADE_LIGHT)], i / (m - 1)).lerp(rgb("#DCE8A0"), .75 * belly))
    core.rings(rings, skin, "leaf")
    size = [(r[0] - c).length for r, c in zip(rings, middle)]

    # overlapping leaves down its back: a crest row and a row on each flank
    side_axis = Vector((0, -1, LEAN * .3)).normalized()
    count = 15
    for row in range(count):  # one swept mane that shrinks evenly into the curl, so the eye follows it to the seed
        u = row / (count - 1)
        i = 4 + round((m - 22) * u)
        along = (middle[i + 1] - middle[i - 1]).normalized()
        out = along.cross(Vector((0, 1, 0))).normalized()
        if out.dot(middle[i] - lean(COIL)) < 0:
            out = -out
        length = (2.0 - 1.55 * u ** .75) * min(1, .72 + 1.6 * u)
        sweep = out * .8 - along * .75
        core.leaf(length, length * .27 + .04, frame(middle[i] + out * size[i] * .6, sweep, along + out * .5), 0, .8, cup=.4, rows=8)
        for s in (-1, 1):  # a shoulder leaf on each side, lying over the root of the one before
            core.leaf(length * .72, length * .27 + .03, frame(middle[i] + (out * .75 + side_axis * s * .6).normalized() * size[i] * .8, sweep + side_axis * s * .42 - along * .3,
                                                             out * .6 + side_axis * s), 0, .5, cup=-.22, rows=7)

    # a collar of big leaves hides where root becomes stem
    for k in range(6):
        a = TAU * k / 6 + rnd.uniform(-.12, .12)
        d = Vector((math.cos(a), math.sin(a), 0))
        core.leaf((1.35, .95)[k % 2] * rnd.uniform(.95, 1.08), (.42, .3)[k % 2], frame(Vector((1.0, .08, .86)) + d * .36, d + Vector((0, 0, .55)), Vector((0, 0, 1)) - d * .6),
                  .25, -1.15, cup=.3, rows=6)

    # the living seed, hung from the tip of the coil
    seed = lean(COIL) + Vector((-.02, -.42, -.03))
    drop = [(.03, -1.2), (.2, -1.02), (.55, -.72), (.86, -.3), (.95, .1), (.84, .5), (.55, .8), (.05, .95)]
    points = [polar(q, TAU * i / 20, z) for q, z in drop for i in range(20)]
    faces = [(j * 20 + i, j * 20 + (i + 1) % 20, (j + 1) * 20 + (i + 1) % 20, (j + 1) * 20 + i) for j in range(len(drop) - 1) for i in range(20)]
    core.add(points, faces, PINK, "glow-seed", Matrix.Translation(seed) @ Matrix.Scale(SEED_RADIUS, 4),
             [(min(.98, max(.02, Vector((p.x, p.y, p.z * .8)).normalized().dot(Vector((0, -.67, .74))))), .25) for p in points])
    tip, top = middle[-1], seed + Vector((0, 0, SEED_RADIUS * .9))
    core.tube([middle[-3], tip, (tip + top) / 2 + Vector((0, 0, .12)), top], [size[-1], .1, .08, .12], JADE_LIGHT, "leaf", 8, 4)
    for k in range(5):
        a = TAU * k / 5 + .3
        d = Vector((math.cos(a), math.sin(a), 0))
        core.leaf(.5, .16, frame(top, d, Vector((0, 0, 1))), .15, -1.7, cup=-.2, rows=5, half=1)
    whorl = Matrix.Translation(seed) @ Matrix.Rotation(math.radians(48), 4, "X")
    for k in range(9):
        turn, big = TAU * k / 9, (1, .7, .85)[k % 3]
        points, outs, widths = [], [], []
        for i in range(9):
            t = i / 8
            a = turn + .7 * t
            points.append(whorl @ polar(SEED_RADIUS * .75 + .36 * big * t, a, -.06 + .1 * t))
            outs.append(whorl.to_3x3() @ Vector((0, 0, 1)))
            widths.append(max(.01, .17 * big * math.sin(math.pi * min(1, .3 + .7 * t)) ** .8))
        ribbon(core, points, outs, widths, .04, material="glow-seed")
    core.seed = seed
    return core


def nature_shield(number, angle, seed):
    """One of three leaves that close over the seed like an iris."""
    shield = Piece(f"nature-shield-{number}")
    face = Vector((0, -1, LEAN)).normalized()  # towards the camera
    up = Vector((0, LEAN, 1)).normalized()
    arm = Vector((1, 0, 0)) * math.cos(angle) + up * math.sin(angle)
    swirl = Vector((1, 0, 0)) * -math.sin(angle) + up * math.cos(angle)
    root = seed + arm * 1.4 + face * (.3 + .05 * number)
    shield.leaf(1.36, .54, frame(root, -arm + swirl * .42 + face * .42, face), .15, -.75, cup=-.3, thickness=.07, rows=9, half=3, point=.7,
                stops=[(0, JADE), (.35, JADE_LIGHT), (.8, LIME), (1, "#EDF3A8")], rim="#F1F7B8")
    return shield


# ---------------------------------------------------------------- materials, shade and export
def glow_map(name, strips):
    """64 px of plain colour ramps. A vertex picks its place on a ramp with its UV."""
    n = 64
    px = np.ones((n, n, 4), np.float32)
    for x in range(n):
        for half, stops in enumerate(strips):
            px[half * n // 2:(half + 1) * n // 2, x, :3] = ramp(stops, x / (n - 1))
    # stored as sRGB
    px[..., :3] = np.where(px[..., :3] <= .0031308, px[..., :3] * 12.92, 1.055 * px[..., :3] ** (1 / 2.4) - .055)
    image = bpy.data.images.new(name, n, n)
    image.pixels.foreach_set(px.ravel())
    image.file_format = "PNG"
    image.pack()
    return image


def materials():
    made = {}
    for name in (*SURFACES, *GLOWS):
        m = made[name] = bpy.data.materials.new("base-" + name)
        m.use_nodes = True
        nodes, links = m.node_tree.nodes, m.node_tree.links
        b = nodes["Principled BSDF"]
        b.inputs["Roughness"].default_value = SURFACES.get(name, .5)
        if name in SURFACES:
            color = nodes.new("ShaderNodeVertexColor")
            color.layer_name = "Color"
            links.new(color.outputs[0], b.inputs["Base Color"])
            continue
        b.inputs["Base Color"].default_value = (0, 0, 0, 1)
        b.inputs["Emission Strength"].default_value = GLOWS[name]
        if name in ("glow-violet", "glow-nectar"):
            b.inputs["Emission Color"].default_value = (*rgb("#8A78F0" if name == "glow-violet" else "#D6EE4E"), 1)
            continue
        # lower strip: the heart, from its edge to its middle. Upper strip: what peels off it, from root to tip.
        strips = {"glow-sun": ([(0, "#E2480A"), (.3, "#FF7A12"), (.62, "#FFB52E"), (.88, "#FFE07A"), (1, "#FFF3C4")],
                               [(0, "#FFC438"), (.4, "#FF8C18"), (.7, "#EE5410"), (1, "#7E1C0A")]),
                  "glow-seed": ([(0, "#B01C6E"), (.35, "#FF4FA8"), (.75, "#FF8FC6"), (1, "#FFE0EE")],
                                [(0, "#FF9CCB"), (.5, "#FF4FA8"), (1, "#B01C6E")])}[name]
        image = nodes.new("ShaderNodeTexImage")
        image.image = glow_map(name, strips)
        links.new(image.outputs[0], b.inputs["Emission Color"])
    return made


def shade(pieces, around, heart, light, reach):
    """Paints light into the vertex colours, as an illustrator would.

    Creases and undersides turn violet instead of black, edges catch a little light, and the heart
    throws its own colour on whatever faces it and is not hidden from it.
    """
    verts, faces = [], []
    for piece in around:
        for v, f, _, material, _ in piece.meshes:
            if material in GLOWS:
                continue
            faces += [tuple(i + len(verts) for i in q) for q in f]
            verts += v
    ground = len(verts)
    verts += [Vector(p) for p in ((-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0))]
    tree = BVHTree.FromPolygons(verts, faces + [(ground, ground + 1, ground + 2, ground + 3)])
    rnd = random.Random(1)
    rays = [Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() for _ in range(48)]
    shadow, light = Vector((.34, .26, .56)), rgb(light)
    for piece in pieces:
        for k, (v, f, colors, material, uvs) in enumerate(piece.meshes):
            if material in GLOWS:
                continue
            bm = bmesh.new()
            made = [bm.verts.new(p) for p in v]
            for q in {frozenset(q): q for q in f}.values():
                bm.faces.new([made[i] for i in q])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.normal_update()
            shaded = []
            for vert, c in zip(made, colors):
                n = vert.normal
                hits = 0.0
                for ray in rays:
                    distance = tree.ray_cast(vert.co + n * .02, (ray + n * 1.05).normalized(), 1.3)[3]
                    hits += 0 if distance is None else 1 - distance / 1.3
                dark = min(1, 1.5 * hits / len(rays)) * .8 + .28 * max(0, -n.z)
                c = Vector([x * (1 + (s - 1) * min(1, dark)) for x, s in zip(c, shadow)])
                if material != "leaf" and vert.link_edges:  # sharp outward edges
                    bend = -sum((e.other_vert(vert).co - vert.co).normalized().dot(n) for e in vert.link_edges) / len(vert.link_edges)
                    c = c.lerp(Vector((1, .97, .94)), max(0, min(.4, (bend - .22) * 1.6)) * (.15 if material == "graphite" else 1))
                to = heart - vert.co
                facing = max(0, n.dot(to.normalized()) * .8 + .2)
                hit = tree.ray_cast(vert.co + n * .02, to.normalized(), to.length)[3]
                glow = facing * max(0, 1 - to.length / reach) ** 1.3 * (1 if hit is None else .25)
                shaded.append(c.lerp(light, min(.8, glow * (.55 if material == "graphite" else 1.3))))
            bm.free()
            piece.meshes[k] = (v, f, shaded, material, uvs)


def build(piece, made):
    """One object per piece, with a slot for each material."""
    bm = bmesh.new()
    color, uv = bm.loops.layers.float_color.new("Color"), bm.loops.layers.uv.new("UVMap")
    slots = []
    for verts, faces, colors, material, uvs in piece.meshes:
        if material not in slots:
            slots.append(material)
        new = [bm.verts.new(v) for v in verts]
        for f in faces:
            face = bm.faces.new([new[i] for i in f])
            face.material_index, face.smooth = slots.index(material), True
            for loop, i in zip(face.loops, f):
                loop[color] = (*colors[i], 1)
                loop[uv].uv = uvs[i] if uvs else (0, 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(piece.name)
    bm.to_mesh(me)
    bm.free()
    me.set_sharp_from_angle(angle=math.radians(38))
    for s in slots:
        me.materials.append(made[s])
    o = bpy.data.objects.new(piece.name, me)
    bpy.context.scene.collection.objects.link(o)
    low = [min(v.co[i] for v in me.vertices) for i in range(3)]
    high = [max(v.co[i] for v in me.vertices) for i in range(3)]
    print(f"{piece.name}: {len(me.polygons)} triangles, from {[round(x, 2) for x in low]} to {[round(x, 2) for x in high]}")
    return o


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = materials()
    robot = robot_core()
    nature = nature_core()
    print("seed centre", [round(x, 2) for x in nature.seed * NATURE_SCALE])
    sides = {
        "robot": (robot, [robot_shield(i + 1, Matrix.Rotation(a, 4, "Z"), size) for i, (a, size) in enumerate(ARMS)]),
        "nature": (nature, [nature_shield(i + 1, math.radians(a), nature.seed) for i, a in enumerate((205, 85, 325))]),
    }
    for side, (core, shields) in sides.items():
        if side == "nature":  # a building is at most 5 m tall
            for piece in (core, *shields):
                piece.meshes = [([p * NATURE_SCALE for p in v], *rest) for v, *rest in piece.meshes]
        heart, light, reach = (SUN, "#FF9A2E", 3.4) if side == "robot" else (nature.seed * NATURE_SCALE, PINK, 1.5)
        shade([core], [core], heart, light, reach)
        shade(shields, [core, *shields], heart, light, reach)
        moving = [robot_sun()] if side == "robot" else []
        objects = [build(p, made) for p in (core, *shields, *moving)]
        for o in objects:
            if o.name == "robot-sun":
                o.location, o.rotation_euler = SUN, (SUN_TILT, 0, 0)
        if "--blend" in sys.argv:
            slot = "landmark-" + side
            c = bpy.data.collections.new(slot)
            for o in objects:
                c.objects.link(o)
            bpy.data.libraries.write(os.path.join(sys.argv[sys.argv.index("--blend") + 1], slot + ".blend"), {c}, fake_user=True)
    everything = list(bpy.context.scene.objects)
    for o in everything:
        for other in everything:
            other.hide_render = other is not o
        o.location, o.rotation_euler = (0, 0, 0), (0, 0, 0)
        export(os.path.join(CONTENT, o.name, o.name + ".glb"))


if __name__ == "__main__":
    main()
