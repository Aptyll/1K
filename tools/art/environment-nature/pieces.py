"""The land that belongs to neither army: meadow, golden trees, shrubs and rocks. Few elements, big calm shapes.

Blender axes: +X towards nature, -Y towards the camera, +Z up.
"""

import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from sculpt import Limb, color, cut, join, lerp, matte, sculpt, smooth, unit

# ---------------- plants: a few thick cushions of leaves, each with one designed outline ----------------


def cushion(centre, radius, height, tilt, tips, turn, droop, fold=1.0, bottom=0.3):
    """A thick pad of leaves, domed on top and flat below. Broad pointed tips stand out round its rim."""
    centre = np.asarray(centre, float)
    up = unit([*tilt, 1.0])
    right = unit(np.cross([0, 1.0, 0], up))
    back = np.cross(up, right)

    def distance(p):
        away = p - centre
        x, y, z = away @ right / radius, away @ back / radius, away @ up / height
        r, angle = np.hypot(x, y), np.arctan2(y, x) + turn
        angle = angle + 0.30 * np.sin(2 * angle + turn) + 0.16 * np.sin(3 * angle + 2 * turn)  # so no two tips are alike
        wave = 0.5 * tips * angle
        tip = np.abs(np.cos(wave)) ** 0.6 - 0.62 + 0.75 * (1 - np.abs(np.sin(wave))) ** 1.6
        reach = (1 + 0.24 * fold * tip * smooth(0.3, 1.0, r)) * (1 + 0.10 * np.sin(angle + turn))
        z = z + droop * r**2.2 + 0.10 * fold * (1 - np.abs(np.cos(wave)) ** 0.5) * smooth(0.3, 0.9, r)
        dome = (np.sqrt((r / reach) ** 2 + z**2 + 1e-6) - 1) * min(radius, height) * 0.8
        return cut(dome, (-z - bottom) * height, 0.10 * radius)

    return distance


def leaves(cushions, tones, step, name):
    """cushions: (centre, radius, distance function). Light on top, dark below, with one clear change between them."""
    low = np.min([np.asarray(c) - r * 1.35 for c, r, _ in cushions], 0)
    high = np.max([np.asarray(c) + r * 1.35 for c, r, _ in cushions], 0)
    under, side, top = map(color, tones)

    def shape(p):
        total = cushions[0][2](p)
        for _, _, distance in cushions[1:]:
            total = join(total, distance(p), 0.03)
        return total

    def paint(p, n):
        lit = n[:, 2] * 0.85 - n[:, 0] * 0.18 + n[:, 1] * 0.22
        return lerp(lerp(under, side, smooth(-0.1, 0.25, lit)[:, None]), top, smooth(0.35, 0.6, lit)[:, None])

    return sculpt(shape, low, high, step, paint, name, matte("foliage", roughness=0.7))


def crescent(centre, length, depth, thick, tilt, turn, rise=0.50, folds=1.9):
    """A long boat of leaves whose two pointed ends sweep up. Its rim has a few broad folds."""
    centre = np.asarray(centre, float)
    c, s = math.cos(turn), math.sin(turn)
    along = unit([c, s, math.tan(tilt)])
    across = np.array([-s, c, 0.0])
    up = np.cross(along, across)

    def distance(p):
        away = p - centre
        x, y, z = away @ along / length, away @ across, away @ up
        out = np.clip(np.abs(x), 0, 1)
        taper = np.maximum((1 - out**1.7), 0.01) ** 0.9
        side = np.clip(np.abs(y) / depth, 0, 1)
        # Broad leaves that sweep outwards to the tips: folded at the rim, smooth along the back.
        fold = lerp(1.0, np.abs(np.cos(math.pi * folds * np.maximum(np.abs(x) - 0.42 * side, 0))) ** 0.5, smooth(0.15, 0.8, side))
        lift = rise * length * np.abs(x) ** 2.3 + 0.10 * depth * (np.abs(y) / depth) ** 2
        wide, high = depth * taper * (0.72 + 0.34 * fold), thick * taper ** 0.8 * (0.80 + 0.20 * fold)
        round_ = np.sqrt((y / wide) ** 2 + ((z - lift) / np.where(z > lift, high, 0.62 * high)) ** 2 + 1e-6) - 1
        return np.maximum(round_ * np.minimum(wide, high) * 0.8, (np.abs(x) - 1) * length)

    return distance


def tree(height=5.6, seed=0):
    """The tree of this world: a trunk that swings from side to side, with one upswept crescent of leaves at each swing."""
    random, k = np.random.default_rng(seed), height / 5.6
    hand = -1 if seed % 2 else 1
    boats = []
    for (x, y, z), length, depth, thick, tilt, turn in (
        ((-0.90, -0.15, 2.45), 1.95, 1.15, 0.66, -0.14, 0.14),
        ((0.85, 0.10, 3.50), 1.75, 1.05, 0.62, 0.16, -0.18),
        ((-0.25, 0.15, 4.65), 1.35, 0.90, 0.58, -0.10, 0.12),
    ):
        centre = np.array([hand * x, y, z]) * k
        boats.append((centre, length * k * 1.12, crescent(centre, length * k, depth * k, thick * k, hand * tilt, hand * turn + random.uniform(-0.1, 0.1))))
    sway = np.array([(0.25, 0, -0.2), (0.35, 0, 0.8), (-0.55, 0, 2.0), (-0.45, 0, 2.7), (0.55, 0.05, 3.2), (0.45, 0.05, 3.8), (-0.15, 0.1, 4.6)])
    limbs = [Limb(sway * [hand * k, k, k], np.array([0.52, 0.34, 0.29, 0.25, 0.21, 0.17, 0.12]) * k, ridges=5)]
    for i in range(3):
        a = i * math.tau / 3 + 0.6 + random.uniform(-0.3, 0.3)
        foot = hand * 0.27
        limbs.append(Limb(np.array([(foot, 0, 0.5), (foot + 0.5 * math.cos(a), 0.5 * math.sin(a), 0.1), (foot + 0.95 * math.cos(a), 0.95 * math.sin(a), -0.1)]) * k, np.array([0.24, 0.07]) * k))

    def wood(p):
        total = limbs[0](p)
        for limb in limbs[1:]:
            total = join(total, limb(p), 0.14 * k)
        return total

    def paint(p, n):
        return lerp(color("trunk_dark"), color("trunk_light"), smooth(-0.4, 0.5, n[:, 1] * 0.5 - n[:, 0] * 0.5 + n[:, 2] * 0.4)[:, None])

    trunk = sculpt(wood, np.array([-1.4, -1.3, -0.12]) * k, np.array([1.4, 1.3, 4.7]) * k, 0.045 * k, paint, "trunk", matte("bark"))
    return [trunk, leaves(boats, ("crown_under", "crown_side", "crown_top"), 0.06 * k, "crown")]


def shrub(seed=1):
    """Two of the same cushions, sitting on the ground."""
    random, cushions = np.random.default_rng(seed), []
    for x, y, radius, height, tips in ((0, 0.1, 1.0, 0.85, 6), (0.95, -0.30, 0.62, 0.55, 5)):
        centre = np.array([x, y, 0.2 * height])
        cushions.append((centre, radius, cushion(centre, radius, height, (x * 0.2, -0.12), tips, random.uniform(0, 6.28), 0.34, bottom=0.6)))
    return [leaves(cushions, ("shrub_under", "shrub_side", "shrub_top"), 0.035, "shrub")]


# ---------------- rocks ----------------


def rock(size=(1.5, 1.15, 1.0), seed=1):
    """One block of stone with a few big worn faces."""
    random = np.random.default_rng(seed)
    angles = np.linspace(0, 2 * math.pi, 6, endpoint=False) + random.uniform(-0.3, 0.3, 6)
    faces = [unit([math.cos(a), math.sin(a), random.uniform(0.15, 0.6)]) for a in angles] + [unit([0.18, -0.12, 1.0])]
    depth = [random.uniform(0.62, 0.86) for _ in angles] + [0.62]
    size = np.array(size)

    def shape(p):
        q, total = p / size, None
        for face, d in zip(faces, depth):
            total = q @ face - d if total is None else cut(total, q @ face - d, 0.07)
        return total * size.min()

    def paint(p, n):
        return lerp(color("rock_dark"), color("rock_light"), smooth(0.15, 0.75, n[:, 2] + 0.25 * n[:, 1] - 0.2 * n[:, 0])[:, None])

    return [sculpt(shape, -size * [1.4, 1.4, 0.15], size * [1.4, 1.4, 1.2], 0.05, paint, "rock", matte("rock"))]


# ---------------- meadow ----------------

INNER, OUTER, END = 6.9, 45.0, 85.0
#: How the grass rolls over the cliff: distance back from the edge, and height.
LIP = [(0.10, -0.9), (0.0, -0.45), (0.10, -0.12), (0.38, 0.0)]
#: Broad lighter patches: centre in game axes, and half its size.
PATCHES = [
    (15, -17.5, 7.0, 2.8), (31, -11.5, 6.2, 2.4), (46, -19, 7.5, 3.0), (64, -11, 6.5, 2.8), (24, -28, 9.0, 3.2), (56, -31, 9.0, 3.4),
    (13, 13.6, 5.4, 2.3), (30, 11.0, 6.6, 2.3), (45, 15.5, 6.6, 2.7), (64, 11, 6.2, 2.6), (22, 25, 8.0, 3.0),
]  # fmt: skip


def edge(z):
    """X of the cliff edge on nature's bank, in game axes. The gorge of the battlefield module is built to the same line."""
    return 6.3 + 0.7 * math.sin(0.35 * z + 0.6) + 0.3 * math.sin(0.83 * z + 2.0)


def patch(x, z, wide, deep):
    turns = [2 * math.pi * i / 56 for i in range(56)]
    return [
        (x + wide * math.cos(a) * (1 + 0.20 * math.sin(2 * a + x)), z + deep * math.sin(a) * (1 + 0.22 * math.cos(3 * a + x)))
        for a in turns
    ]


def meadow():
    """One bank of the river. The patches lie in the same plane as the grass, so buildings stand flat on both."""
    vertices, faces, tones = [], [], []

    def add(points, triangles, tone):
        start = len(vertices)
        vertices.extend(points)
        faces.extend([i + start for i in t] for t in triangles)
        tones.extend([tone] * len(triangles))

    for side in (-1, 1):
        rows = [side * (INNER + (OUTER - INNER) * i / 40) for i in range(41)]
        back, _ = LIP[-1]
        outline = [(edge(z) + back, z) for z in rows] + [(END, rows[-1]), (END, rows[0])]
        shapes = [outline] + [patch(*p) for p in PATCHES if p[1] * side > 0]
        points, loops = [], []
        for shape in shapes:
            loops.append(list(range(len(points), len(points) + len(shape))))
            points.extend(Vector(p) for p in shape)
        flat, _, triangles, _, _, origins = delaunay_2d_cdt(points, [], loops, 1, 1e-4)
        light = [any(o > 0 for o in owners) for owners in origins]
        for tone in (0, 1):
            add([(x, -z, 0.0) for x, z in flat], [t for t, is_light in zip(triangles, light) if is_light == bool(tone)], tone)
        rolled = [(edge(z) + off, -z, y) for off, y in LIP for z in rows]
        n = len(rows)
        add(rolled, [(k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i) for k in range(len(LIP) - 1) for i in range(n - 1)], 0)

    mesh = bpy.data.meshes.new("meadow")
    mesh.from_pydata(vertices, [], faces)
    for tone in ("meadow", "meadow_light"):
        mesh.materials.append(matte(tone.replace("_", "-"), tone, 0.9))
    mesh.polygons.foreach_set("material_index", tones)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    # Every face looks up or out over the river.
    for face in mesh.polygons:
        if face.normal.z < -1e-3 or (abs(face.normal.z) <= 1e-3 and face.normal.x > 0):
            face.flip()
    mesh.validate()
    made = bpy.data.objects.new("meadow", mesh)
    bpy.context.scene.collection.objects.link(made)
    return [made]
