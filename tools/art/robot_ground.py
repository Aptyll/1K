"""Builds the robot side's ground: road, curbs, yards and the edge over the gorge.

    pip install bpy==5.3.1
    python tools/art/robot_ground.py            # writes every .glb into src/modules/environment-robots/content
    python tools/art/robot_ground.py out.blend  # also saves the pieces for the shared benchmark scene

Land changes sides in strips 7 m long, so every piece is one strip and repeats along X without a seam.
Blender axes: X along the lane, the camera is at -Y, Z is up. The game's Z is Blender's -Y.
Surfaces are flat tones planned in the model. Soft shading in corners is stored in vertex colours.
"""

import os
import random
import sys
from math import atan2, cos, degrees, pi, radians, sin

import bpy  # first, because it brings bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/modules/environment-robots/content")
STRIP = 7.0  # LAND.stripWidth
PLOTS = (15.5, 9.5, -9.5)  # PLOT_Z, with the sign turned round for Blender
PLOT_SIZE = (5.5, 4.0)

# name: linear colour, roughness, metallic. Pearl is for units, so nothing here is lighter than CONCRETE.
MATERIALS = {
    "road": ((.100, .120, .152), .55, 0),
    "road-mark": ((.165, .190, .232), .55, 0),
    "joint": ((.024, .029, .042), .60, 0),
    "paving": ((.168, .163, .198), .70, 0),
    "hatch": ((.112, .102, .152), .70, 0),
    "concrete": ((.205, .198, .235), .60, 0),
    "steel": ((.280, .265, .310), .45, 0),
    "paint": ((.694, .117, .014), .40, 0),
    "feed": ((.780, .300, .030), .45, 0),  # painted, not lit: glow is kept for what matters in play
    "grass": ((.052, .135, .082), .85, 0),
    "grass-light": ((.080, .190, .100), .85, 0),
    "leaf": ((.060, .205, .120), .65, 0),
    "leaf-under": ((.018, .070, .066), .70, 0),
    "bark": ((.115, .070, .105), .85, 0),
}
NAMES = list(MATERIALS)
NO_SHADE = {"grass", "grass-light", "road", "road-mark"}  # big calm planes: corner shading only streaks them


def move(x=0, y=0, z=0, rx=0, ry=0, rz=0):
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(radians(rz), 4, "Z")
            @ Matrix.Rotation(radians(ry), 4, "Y") @ Matrix.Rotation(radians(rx), 4, "X"))


STAND = Matrix.Rotation(radians(90), 4, "X")  # turns an XY outline upright, facing -Y


def rect(w, d, x=0, y=0):
    return [(x - w / 2, y - d / 2), (x + w / 2, y - d / 2), (x + w / 2, y + d / 2), (x - w / 2, y + d / 2)]


def octagon(w, d, c, x=0, y=0):
    a, b = w / 2, d / 2
    return [(x + u, y + v) for u, v in ((-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c),
                                        (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c))]


class Piece:
    def __init__(self):
        self.bm = bmesh.new()
        self.tint = self.bm.verts.layers.float.new("tint")

    def merge(self, part, material, at=None, tint=1.0):
        at = at or Matrix()
        copy = {}
        for v in part.verts:
            copy[v] = self.bm.verts.new(at @ v.co)
            copy[v][self.tint] = tint
        for f in part.faces:
            g = self.bm.faces.new([copy[v] for v in f.verts])
            g.material_index, g.smooth = NAMES.index(material), True
        part.free()

    def prism(self, outline, z0, z1, material, bevel=.04, at=None, tint=1.0, under=False, clip=None):
        """An outline pulled up from z0 to z1. `under` bevels the lower edge too. `clip` cuts it at x = -clip and clip."""
        b = bmesh.new()
        low, high = ([b.verts.new((x, y, z)) for x, y in outline] for z in (z0, z1))
        b.faces.new(high)
        b.faces.new(low[::-1])
        for i in range(len(outline)):
            j = (i + 1) % len(outline)
            b.faces.new((low[i], low[j], high[j], high[i]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        if bevel:
            b.normal_update()
            edges = [e for e in b.edges if e.calc_face_angle(0) > .5 and (under or max(v.co.z for v in e.verts) > z0 + 1e-5)]
            bmesh.ops.bevel(b, geom=edges, offset=bevel, segments=2, profile=.6, affect="EDGES", clamp_overlap=True)
        if clip:
            for side in (-1, 1):
                bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=(side * clip, 0, 0),
                                       plane_no=(side, 0, 0), clear_outer=True)
        self.merge(b, material, at, tint)

    def box(self, x, y, z, w, d, h, material, bevel=.04, tint=1.0):
        self.prism(rect(w, d), 0, h, material, bevel, move(x, y, z), tint, under=True)

    def lathe(self, profile, material, at=None, sides=28):
        b = bmesh.new()
        rings = [[b.verts.new((r * cos(2 * pi * i / sides), r * sin(2 * pi * i / sides), z)) for r, z in profile] for i in range(sides)]
        for i in range(sides):
            for j in range(len(profile) - 1):
                c, d = rings[i], rings[(i + 1) % sides]
                b.faces.new((c[j], d[j], d[j + 1], c[j + 1]))
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        self.merge(b, material, at)

    def drum(self, r, half, bevel, material, at):
        self.lathe([(0, -half), (r - bevel, -half), (r, -half + bevel), (r, half - bevel), (r - bevel, half), (0, half)], material, at)

    def profile_x(self, profile, x0, x1, material, y=0, mirror=1):
        """A (sideways, up) profile pulled along X, open at both ends so that strips meet without a line."""
        b = bmesh.new()
        ends = [[b.verts.new((x, y + mirror * u, w)) for u, w in profile] for x in (x0, x1)]
        for i in range(len(profile) - 1):
            b.faces.new((ends[0][i], ends[1][i], ends[1][i + 1], ends[0][i + 1]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        if sum(f.normal.z for f in b.faces) < 0:
            bmesh.ops.reverse_faces(b, faces=b.faces)
        self.merge(b, material)

    def finish(self, name):
        bm = self.bm
        bm.normal_update()
        shade = bm.verts.layers.float_color.new("Shade")
        tree, rnd = BVHTree.FromBMesh(bm), random.Random(7)
        rays = [Vector([rnd.gauss(0, 1) for _ in range(3)]).normalized() for _ in range(24)]
        for v in bm.verts:
            k = v[self.tint]
            if not all(NAMES[f.material_index] in NO_SHADE for f in v.link_faces):
                hits = 0
                for ray in rays:
                    out = ray if ray.dot(v.normal) > 0 else -ray
                    hits += tree.ray_cast(v.co + v.normal * .012, out, .7)[0] is not None
                k *= 1 - .5 * (hits / len(rays)) ** .8
            v[shade] = (min(k, 1), min(k ** 1.12, 1), min(k ** .94, 1), 1)  # shade leans blue-violet, not gray
        bm.verts.layers.float.remove(bm.verts.layers.float["tint"])
        used = sorted({f.material_index for f in bm.faces})
        for f in bm.faces:
            f.material_index = used.index(f.material_index)
        mesh = bpy.data.meshes.new(name)
        for i in used:
            mesh.materials.append(material(NAMES[i]))
        bm.to_mesh(mesh)
        bm.free()
        mesh.set_sharp_from_angle(angle=radians(38))
        obj = bpy.data.objects.new(name, mesh)
        obj.modifiers.new("normals", "WEIGHTED_NORMAL").keep_sharp = True
        bpy.context.scene.collection.objects.link(obj)
        return obj


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    colour, rough, metal = MATERIALS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value, shader.inputs["Metallic"].default_value = rough, metal
    shade, mix = tree.nodes.new("ShaderNodeVertexColor"), tree.nodes.new("ShaderNodeMix")
    shade.layer_name = "Shade"
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value, mix.inputs[6].default_value = 1, (*colour, 1)
    tree.links.new(shade.outputs[0], mix.inputs[7])
    tree.links.new(mix.outputs[2], shader.inputs["Base Color"])
    return m


# ---------------------------------------------------------------- pieces
HALF = STRIP / 2
CURB = [(-.5, -.4), (-.5, .06), (-.46, .1), (-.34, .1), (-.34, .04), (-.22, .04), (-.22, .24), (-.14, .32), (.34, .32), (.44, .24), (.5, .02), (.5, -.4)]


def road(p):
    """Chevron plates that point at nature. Two to a strip, cut square at the ends."""
    tip, pitch, gap = 2.2, STRIP / 2, .025
    p.prism(rect(STRIP, 12), -.5, -.03, "joint", 0)
    lean = lambda y: tip * (1 - abs(y) / 6)  # noqa: E731
    for k in range(-2, 2):
        for y0, y1 in ((-6, -2.4), (-2.4, 2.4), (2.4, 6)):
            ys = [y0 + gap, *([0] if y0 < 0 < y1 else []), y1 - gap]
            left, right = k * pitch + gap, (k + 1) * pitch - gap
            p.prism([(left + lean(y), y) for y in ys] + [(right + lean(y), y) for y in reversed(ys)],
                    -.3, 0, "road", .035, clip=HALF, tint=.9 if y0 == -2.4 else 1)
    w = .42  # one painted arrow, close in tone so that it never competes with a unit
    p.prism([(-.9 + lean(y), y) for y in (-1.8, 0, 1.8)] + [(-.9 - w + lean(y), y) for y in (1.8, 0, -1.8)], -.02, .006, "road-mark", 0)
    for side in (-1, 1):
        p.profile_x(CURB, -HALF, HALF, "concrete", side * 6.5, side)
        p.box(HALF - .02, side * 6.62, -.2, .04, .74, .525, "joint", 0)


def plot(p, y, feed):
    """A lift hatch set in a rim. The building stands on it."""
    w, d = PLOT_SIZE
    p.prism(rect(STRIP, d + .5, 0, y), -.5, -.12, "joint", 0)
    a, b = (w / 2 + .22, d / 2 + .22), (w / 2 - .12, d / 2 - .12)
    outer, inner = ([(sx * q[0], y + sy * q[1]) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for q in (a, b))
    for i in range(4):
        j = (i + 1) % 4
        p.prism([outer[i], outer[j], inner[j], inner[i]], -.3, .05, "concrete", .035)
    for sx in (-1, 1):
        p.prism(rect(HALF - a[0], 2 * a[1], sx * (HALF + a[0]) / 2, y), -.3, 0, "paving", 0)
        for sy in (-1, 1):
            x0, x1 = sorted((sx * .03 + .35 * sy, sx * (b[0] - .05)))
            y0, y1 = sorted((sy * .03, sy * (b[1] - .05)))
            p.prism(rect(x1 - x0, y1 - y0, (x0 + x1) / 2, y + (y0 + y1) / 2), -.2, -.03, "hatch", .03, tint=.93 + .07 * sx * sy)
    if feed:
        p.box(0, y + feed * (a[1] + .28), -.05, .24, .62, .07, "feed", 0)


def paving(p, y0, y1):
    """Two flat tones cut on the same angle as the road."""
    y, d = (y0 + y1) / 2, abs(y1 - y0)
    p.prism(rect(STRIP, d, 0, y), -.5, -.03, "joint", 0)
    p.prism(rect(STRIP - .04, d - .04, 0, y), -.3, 0, "paving", .03)


def yard(p):
    a = PLOT_SIZE[1] / 2 + .22
    far, middle, near = PLOTS
    paving(p, 7, middle - a)
    plot(p, middle, 1)
    paving(p, middle + a, far - a)
    plot(p, far, -1)
    p.box(0, (middle + far) / 2, -.05, STRIP, .3, .07, "feed", 0)  # light runs between the two rows and into both
    paving(p, far + a, 19)
    paving(p, near + a, -7)
    plot(p, near, 0)
    lawn = near - a
    p.prism(rect(STRIP, 19 + lawn, 0, (lawn - 19) / 2), -.5, -.04, "grass", 0)
    p.profile_x([(-.18, -.4), (-.18, .04), (-.12, .1), (.12, .1), (.18, .04), (.18, -.4)], -HALF, HALF, "concrete", lawn, 1)
    wave = [(-HALF + STRIP * i / 20, -15.6 + .8 * sin(2 * pi * i / 20)) for i in range(21)]
    p.prism([(-HALF, -19), (HALF, -19), *wave[::-1]], -.2, .02, "grass-light", 0)


def apron(p):
    """Plain ground under and behind the base, right across the field."""
    for y0, y1 in ((-19, -11), (-11, -4), (-4, 4), (4, 11), (11, 19)):
        paving(p, y0, y1)


def deck(p):
    """Below the curb on the two bridge strips: the side of the deck, facing the camera and the far bank."""
    for side in (-1, 1):
        p.box(0, side * 6.75, -1.5, STRIP, .6, 1.3, "concrete", 0)
        p.prism(rect(STRIP, .12, 0, side * 7.08), -.55, -.4, "steel", 0)
        for x in (-2.33, 0, 2.33):
            turn = move(x, side * 7.05, -.98, rz=0 if side < 0 else 180) @ STAND
            p.prism(octagon(1.75, .55, .2), -.02, .05, "hatch", .02, turn)
    p.prism(rect(STRIP, 13), -1.7, -.5, "hatch", 0)


def rim(p):
    """Edge of the land over the gorge. Origin on the edge, which faces +X. Reaches 1 m past it."""
    for y0, y1 in ((7, 19), (-19, -7)):
        y, d = (y0 + y1) / 2, y1 - y0
        p.box(-.35, y, -9, .7, d, 8.8, "hatch", .08)
        for z in (-3.6, -6.6):
            p.box(-.25, y, z, .9, d, .45, "concrete", .07)
        for i, (reach, tone) in enumerate(((.35, "concrete"), (1.0, "paving"), (.55, "concrete"))):
            w = d / 3
            p.prism(rect(reach + .5, w - .05, (reach - .5) / 2, y0 + w * (i + .5)), -.55, .14, tone, .07, under=True)
        p.box(.86, y, -.4, .3, 2.2, .36, "paint", .04)
    # One bold machine shape: the jack that carries the bridge from the bank.
    foot, head = Vector((.1, -7.75, -6.2)), Vector((5.0, -7.75, -1.5))
    way = head - foot
    line = move(*foot, ry=-degrees(atan2(way.z, way.x)))
    p.prism(octagon(way.length * .62, 1.2, .3, way.length * .31), -.42, .42, "steel", .1, line @ STAND, under=True)
    p.drum(.34, way.length * .22, .04, "joint", line @ move(way.length * .76, ry=90))
    p.prism(octagon(.5, 1.4, .2, way.length * .60), -.52, .52, "paint", .08, line @ STAND, under=True)
    for at, r in ((foot, 1.0), (head, .7)):
        p.drum(r, .58, .1, "road", move(*at) @ STAND)
        p.drum(r * .55, .68, .07, "paint", move(*at) @ STAND)


def tree(p):
    """Clipped by machines: three big clumps, light on top and dark underneath."""
    p.lathe([(0, -.1), (.17, -.1), (.12, 1), (0, 1)], "bark", None, 8)
    for i, (r, z, h) in enumerate(((.95, .75, 1.7), (.8, 1.75, 1.6), (.58, 2.75, 1.9))):
        at = move(0, 0, z, rz=22 * i)
        p.lathe([(r * .98, 0), (r, h * .12), (r * .8, h * .5), (r * .36, h * .9), (0, h)], "leaf", at, 8)
        p.lathe([(0, h * .06), (r * .55, -h * .1), (r * .98, 0)], "leaf-under", at, 8)


PIECES = {"robot-road": road, "robot-yard": yard, "robot-apron": apron, "robot-deck": deck, "robot-rim": rim, "robot-tree": tree}


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = {}
    for name, make in PIECES.items():
        piece = Piece()
        make(piece)
        objects[name] = piece.finish(name)
    return objects


def main():
    objects = build()
    for name, obj in objects.items():
        for other in objects.values():
            other.hide_render = other is not obj
        export(os.path.join(OUT, name, name + ".glb"))
        print(name, sum(len(f.vertices) - 2 for f in obj.data.polygons), "triangles")
    if len(sys.argv) > 1:
        slot = bpy.data.collections.new("lane-robot")

        def put(name, x, y=0, turn=0):
            copy = objects[name].copy()
            copy.hide_render = False
            copy.matrix_basis = move(x, y, 0, rz=turn)
            slot.objects.link(copy)

        for i in range(4):
            x = -HALF - STRIP * i
            put("robot-road", x)
            put("robot-yard" if i else "robot-deck", x)
        put("robot-rim", -STRIP)
        for x in (-9.2, -23.2):
            put("robot-tree", x, 18.4)
        bpy.data.libraries.write(sys.argv[1], {slot}, compress=True)


if __name__ == "__main__":
    main()
