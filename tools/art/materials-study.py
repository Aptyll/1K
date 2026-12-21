"""Builds the study model that shows every material look: robot looks on the left, nature on the right.

    python tools/art/materials-study.py    # needs `pip install bpy==5.3.1`, or run it with blender -b -P

It is a test piece for shaders, not a unit or prop of the game.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(HERE)
from export_glb import export  # noqa: E402
from materials import linear, look  # noqa: E402

OUT = os.path.join(HERE, "..", "..", "src", "modules", "materials", "content", "materials-study", "materials-study.glb")


def add(name, verts, faces, material, smooth=True, solid=0.0, bevel=0.0, ):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.shade_smooth() if smooth else mesh.shade_flat()
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    if solid:
        thickness = thing.modifiers.new("thickness", "SOLIDIFY")
        thickness.thickness, thickness.offset = solid, 0
    if bevel:
        edge = thing.modifiers.new("edge", "BEVEL")
        edge.width, edge.segments, edge.harden_normals = bevel, 2, not smooth
    return thing


def sheet(name, rows, columns, point, material, **options):
    """A grid of points from point(u, v), with u and v from 0 to 1."""
    verts = [point(c / columns, r / rows) for r in range(rows + 1) for c in range(columns + 1)]
    faces = [(i, i + 1, i + columns + 2, i + columns + 1)
             for r in range(rows) for i in range(r * (columns + 1), r * (columns + 1) + columns)]
    return add(name, verts, faces, material, **options)


def tube(name, points, radii, material, sides=10, grooves=0, depth=0.0):
    """A closed tube through the points. Grooves run along it and turn slowly, as wood grows."""
    points = [Vector(p) for p in points]
    verts, faces = [], []
    side = Vector((0, 1, 0))
    for i, p in enumerate(points):
        along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        across = along.cross(side)
        across = (across if across.length > 1e-3 else along.cross(Vector((1, 0, 0)))).normalized()
        other = along.cross(across)
        for s in range(sides):
            a = 2 * math.pi * s / sides
            fold = abs(math.sin((a * grooves + 1.6 * i / len(points) * math.pi) / 2)) ** 0.5 if grooves else 1
            verts.append(p + (across * math.cos(a) + other * math.sin(a)) * radii[i] * (1 - depth * (1 - fold)))
    for i in range(len(points) - 1):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces += [tuple(reversed(range(sides))), tuple(range(len(verts) - sides, len(verts)))]
    thing = add(name, verts, faces, material)
    recalculate(thing)
    return thing


def recalculate(thing):
    import bmesh
    b = bmesh.new()
    b.from_mesh(thing.data)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(thing.data)
    b.free()


def ball(name, at, radius, material, segments=28):
    rings = segments // 2
    verts = [Vector(at) + Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t))) * radius
             for t in (math.pi * r / rings for r in range(rings + 1)) for a in (2 * math.pi * s / segments for s in range(segments))]
    faces = [(r * segments + s, (r + 1) * segments + s, (r + 1) * segments + (s + 1) % segments, r * segments + (s + 1) % segments)
             for r in range(rings) for s in range(segments)]
    return add(name, verts, faces, material)


def follow(name, point, u, start, end, radius, material):
    """A thin rib along the outside of a sheet, tapered at both ends."""
    steps = 12
    path = [point(u, start + (end - start) * i / steps) for i in range(steps + 1)]
    return tube(name, path, [radius * math.sin(math.pi * (0.06 + 0.88 * i / steps)) ** 0.5 for i in range(steps + 1)], material, 8)


def shell(center, turn, tall, wide, out, lean):
    """A pointed, cupped shell that stands around the heart. turn is where it stands."""
    def point(u, v, off=0.0):
        s = u * 2 - 1
        width = wide * math.sin(math.pi * min(1, 0.10 + v * 0.90)) ** 0.75 * (1 - 0.35 * v)
        angle = turn + s * width / 2 / out
        bulge = out * (0.72 + 0.42 * math.sin(math.pi * (0.12 + 0.80 * v))) + lean * v * v + 0.05 * (1 - abs(s)) ** 2 + off
        return center + Vector((math.cos(angle) * bulge, math.sin(angle) * bulge, (v - 0.45) * tall))
    return point


def petal(center, turn, reach, wide, rise):
    """A broad shell that arches outwards and hangs, so its top faces the sky."""
    outward, across = Vector((math.cos(turn), math.sin(turn), 0)), Vector((-math.sin(turn), math.cos(turn), 0))
    def point(u, v, off=0.0):
        s = u * 2 - 1
        half = wide / 2 * math.sin(math.pi * (0.16 + 0.82 * v)) ** 0.8
        z = rise * math.sin(math.pi * (0.10 + 0.78 * v)) - 0.30 * half / wide * s * s * 2 + off
        return center + outward * (0.22 + reach * v) + across * half * s + Vector((0, 0, z))
    return point


def robot_side():
    pearl, frame, copper = look("pearl-shell"), look("dark-frame"), look("copper-trim")
    heart, violet = look("heart-glow"), look("lamp-glow")
    center = Vector((-2.1, 0, 1.65))
    ball("heart", center, 0.36, heart, 28)
    for degrees in (-148, -32, 90):
        point = shell(center, math.radians(degrees), 1.9, 1.15, 0.62, 0.16)
        sheet("shell", 11, 8, point, pearl, solid=0.06)
        follow("trim", lambda u, v: point(u, v, 0.035), 0.5, 0.10, 0.90, 0.028, copper)
    for degrees in (-90, 30, 150):
        point = petal(center - Vector((0, 0, 0.98)), math.radians(degrees), 0.86, 0.80, 0.42)
        sheet("petal", 11, 8, point, pearl, solid=0.06)
        follow("light", lambda u, v: point(u, v, 0.032), 0.5, 0.18, 0.88, 0.030, violet)
    # The stand: a dark waist with copper rings, on an orange painted foot.
    x, y = center.x, center.y
    profile = [(0.0, 0.42), (0.13, 0.36), (0.24, 0.20), (0.36, 0.14), (0.52, 0.13), (0.70, 0.22), (0.80, 0.30)]
    lathe("waist", (x, y), profile, frame, 28)
    for z, r in ((0.40, 0.165), (0.50, 0.160)):
        ring("ring", (x, y, z), r, 0.026, copper)
    lathe("foot", (x, y), [(0.0, 0.70), (0.10, 0.70), (0.15, 0.65), (0.17, 0.42), (0.17, 0.0)], look("painted-metal"), 6, smooth=False)

    # A light shield, held in a pearl frame.
    shield = Vector((-3.95, -0.15, 0))
    def curve(u, v):
        s = u * 2 - 1
        return shield + Vector((s * 0.52 * (1 - 0.28 * v * v), -0.26 * (1 - s * s), 0.22 + v * 1.65 - 0.10 * s * s * v))
    sheet("shield", 18, 14, curve, look("light-shield"))
    for s in (0, 1):
        points = [curve(s, i / 14) for i in range(15)]
        tube("post", points, [0.075 * (0.55 + 0.45 * math.sin(math.pi * (0.1 + 0.8 * i / 14))) for i in range(15)], pearl, 10)
    tube("cap", [curve(i / 12, 1) + Vector((0, 0, 0.02)) for i in range(13)], [0.05 + 0.05 * math.sin(math.pi * i / 12) for i in range(13)], pearl, 10)
    tube("sill", [curve(i / 12, 0) for i in range(13)], [0.07] * 13, frame, 10)


def lathe(name, at, profile, material, sides, smooth=True):
    verts = [(at[0] + math.cos(2 * math.pi * s / sides) * r, at[1] + math.sin(2 * math.pi * s / sides) * r, z)
             for z, r in profile for s in range(sides)]
    faces = [(i * sides + s, i * sides + (s + 1) % sides, (i + 1) * sides + (s + 1) % sides, (i + 1) * sides + s)
             for i in range(len(profile) - 1) for s in range(sides)]
    return add(name, verts, faces, material, smooth)


def ring(name, at, radius, thickness, material):
    verts, faces = [], []
    for i in range(28):
        a = 2 * math.pi * i / 28
        for j in range(8):
            b = 2 * math.pi * j / 8
            r = radius + math.cos(b) * thickness
            verts.append((at[0] + math.cos(a) * r, at[1] + math.sin(a) * r, at[2] + math.sin(b) * thickness))
            faces.append((i * 8 + j, (i + 1) % 28 * 8 + j, (i + 1) % 28 * 8 + (j + 1) % 8, i * 8 + (j + 1) % 8))
    return add(name, verts, faces, material)


def grown_leaf(base, direction, length, width, material, droop=0.35, roll=0.0):
    """One leaf with a fold along the middle and a tip that hangs."""
    forward = Vector(direction).normalized()
    across = forward.cross(Vector((0, 0, 1))).normalized()
    up = across.cross(forward)
    across, up = across * math.cos(roll) + up * math.sin(roll), up * math.cos(roll) - across * math.sin(roll)
    def point(u, v):
        s = u * 2 - 1
        half = width / 2 * math.sin(math.pi * v ** 0.72) ** 0.85 + 0.004
        fold = abs(s) * half * 0.38
        ripple = 0.02 * math.sin(v * 14 + s * 2) * abs(s)
        return Vector(base) + forward * length * v + across * half * s + up * (fold + ripple) - Vector((0, 0, 1)) * droop * length * v * v
    rows, columns = 8, 4
    thing = sheet("leaf", rows, columns, point, material, solid=0.018)
    paint = thing.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, spot in enumerate(paint.data):
        along = i // (columns + 1) / rows
        amount = max(0.0, (along - 0.45) / 0.55) ** 1.5
        spot.color = [a + (b - a) * amount for a, b in zip(linear("#3FA35F"), linear("#CBE06A"))]
    return thing


def nature_side():
    bark, leaf, tip, blossom = look("creature-bark"), look("leaf", "#FFFFFF", painted=True), look("leaf", "#CBE06A"), look("blossom-glow")
    root = Vector((2.2, 0.1, 0))
    path = [(0, 0, -0.1), (-0.06, 0, 0.25), (0.06, 0.02, 0.65), (0.30, 0.03, 1.05), (0.46, 0, 1.45), (0.36, -0.02, 1.85), (0.05, -0.04, 2.15), (-0.32, -0.06, 2.28), (-0.62, -0.10, 2.20)]
    path = smooth_path([root + Vector(p) for p in path], 4)
    tube("trunk", path, [0.44 * (1 - t) ** 0.8 + 0.05 for t in (i / (len(path) - 1) for i in range(len(path)))], bark, 30, grooves=6, depth=0.24)
    for degrees, reach in ((200, 1.05), (258, 0.9), (318, 1.15), (15, 0.95), (100, 0.9)):
        a = math.radians(degrees)
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        points = [root + Vector((0, 0, 0.50)) + d * 0.10, root + Vector((0, 0, 0.30)) + d * 0.36, root + Vector((0, 0, 0.10)) + d * 0.62 + side * 0.06,
                  root + Vector((0, 0, 0.04)) + d * reach * 0.88, root + Vector((0, 0, -0.06)) + d * reach + side * 0.10]
        points = smooth_path(points, 3)
        tube("root", points, [0.20 * (1 - i / (len(points) - 1)) + 0.04 for i in range(len(points))], bark, 9)
    # Leaves gather in two sprays, with calm bark between them.
    for spot, count, size, start in (((0.10, -0.06, 2.12), 7, 1.0, 10), ((0.42, -0.02, 1.50), 5, 0.82, -70)):
        for i in range(count):
            a = math.radians(start + i * 360 / count * 0.92)
            rise = 0.35 + 0.18 * math.sin(i * 2.4)
            grown_leaf(root + Vector(spot), (math.cos(a), math.sin(a), rise), size * (0.92 + 0.12 * math.sin(i * 1.7)), 0.42 * size, leaf, 0.45, 0.25 * math.sin(i * 3.1))
    # A blossom at the tip of the branch.
    heart = root + Vector((-0.74, -0.14, 2.12))
    for i in range(6):
        a = math.radians(60 * i + 10)
        face = Vector((-0.55, -0.70, 0.35)).normalized()
        first = face.cross(Vector((0, 0, 1))).normalized()
        second = first.cross(face)
        grown_leaf(heart, face * 0.55 + first * math.cos(a) + second * math.sin(a), 0.42, 0.30, blossom, 0.0, 0.0)
    ball("pollen", heart + Vector((-0.06, -0.08, 0.04)), 0.085, tip, 14)


def smooth_path(points, steps):
    """Catmull-Rom through the points."""
    ends = [points[0] * 2 - points[1], *points, points[-1] * 2 - points[-2]]
    out = []
    for i in range(1, len(ends) - 2):
        a, b, c, d = ends[i - 1 : i + 3]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return [*out, points[-1]]


def ground():
    for side, name in ((-1, "ground-paved"), (1, "ground-moss")):
        material = look(name)
        for i in range(2):
            for j in range(2):
                x0 = side * (0.02 + i * 2.6) if side > 0 else side * (0.02 + i * 2.6) - 2.56
                y0 = -2.6 + j * 2.6
                corners = [(x, y) for y in (y0, y0 + 2.56) for x in (x0, x0 + 2.56)]
                verts = [(x, y, z) for z in (-0.35, 0) for x, y in corners]
                add("tile", verts, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6)], material, smooth=False, bevel=0.035)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ground()
    robot_side()
    nature_side()
    export(OUT)
