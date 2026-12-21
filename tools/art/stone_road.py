"""Builds the stone road and the bridge. They belong to neither side and never change.

    pip install bpy==5.3.1
    python tools/art/stone_road.py            # writes every .glb into src/modules/environment-robots/content
    python tools/art/stone_road.py out.blend  # also saves them in place for the shared benchmark scene

The road is one section, 42 m long, that repeats along X without a seam. The stones that reach over an end continue at the
other. Blender axes: X along the lane, the camera is at -Y, Z is up, and units stand on Z = 0.
Every stone has one flat colour, kept in the vertices, so that the whole road is one material.
"""

import os
import random
import sys
from math import cos, pi, sin

import bpy  # first, because it brings bmesh and mathutils
import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/modules/environment-robots/content")
STRIP = 7.0  # LAND.stripWidth
SECTION = 6 * STRIP  # SECTION_LENGTH in road.ts
LANE = 6.0  # FIELD.laneHalfWidth
CURB = 6.5  # the middle of the curbs, which are 1 m wide

# From "The world" in docs/art/GUIDE.md. The road is the calmest thing on screen, so its stones stay close together.
STONES = ("#474C54", "#494E57", "#4B4F59", "#4D525B")
JOINT = "#33363C"
CURBS = ("#7A705F", "#726855")
POST = "#847860"
BRIDGE, BRIDGE_DARK = "#6B655B", "#5C564F"


def linear(colour):
    channels = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels] + [1]


def rect(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


class Piece:
    def __init__(self):
        self.bm = bmesh.new()
        self.colour = self.bm.loops.layers.float_color.new("Color")

    def prism(self, outline, bottom, top, colour, bevel=0.0, upright=False, clip=None, ends=True, lean=(0, 1)):
        """An outline pulled up from bottom to top, with bevelled upper edges and no underside.

        upright: the outline is (x, z) and is pulled along Y instead, with both faces bevelled.
        clip: cut it off at x = 0 and x = clip, less a centimetre so that no light shows between two sections.
        lean: how far the top is moved in X, and its depth in Y compared to the foot.
        ends: False leaves out the walls at both ends in X. Walls hidden under a stone can show through as specks.
        """
        b = bmesh.new()
        low, high = ([b.verts.new((x, h, y) if upright else (x, y, h)) for x, y in outline] for h in (bottom, top))
        for v in high:
            v.co.x += lean[0]
            v.co.y *= lean[1]
        b.faces.new(high)
        if upright:
            b.faces.new(low[::-1])
        for i in range(len(outline)):
            j = (i + 1) % len(outline)
            b.faces.new((low[i], low[j], high[j], high[i]))
        b.normal_update()
        if upright:
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
        elif sum(f.normal.z for f in b.faces) < 0:
            bmesh.ops.reverse_faces(b, faces=b.faces)
        if bevel:
            b.normal_update()
            edges = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(b, geom=edges, offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
        if clip:
            for x, way in ((-.01, -1), (clip + .01, 1)):
                bmesh.ops.bisect_plane(b, geom=[*b.verts, *b.edges, *b.faces], plane_co=(x, 0, 0), plane_no=(way, 0, 0), clear_outer=True)
        if not ends:
            b.normal_update()
            low_x, high_x = min(v.co.x for v in b.verts), max(v.co.x for v in b.verts)
            walls = [f for f in b.faces if abs(f.normal.x) > .99 and f.calc_center_median().x in (low_x, high_x)]
            bmesh.ops.delete(b, geom=walls, context="FACES")
        copies = {v: self.bm.verts.new(v.co) for v in b.verts}
        for f in b.faces:
            made = self.bm.faces.new([copies[v] for v in f.verts])
            for loop in made.loops:
                loop[self.colour] = linear(colour)
        b.free()

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.materials.append(stone())
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def stone():
    if "stone" in bpy.data.materials:
        return bpy.data.materials["stone"]
    made = bpy.data.materials.new("stone")
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = .85
    colour = made.node_tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Color"
    made.node_tree.links.new(colour.outputs[0], shader.inputs["Base Color"])
    return made


def lengths(rnd, count, uneven):
    """Splits a section into this many lengths, each up to `uneven` longer or shorter than the average."""
    parts = [1 + rnd.uniform(-uneven, uneven) for _ in range(count)]
    return [SECTION * part / sum(parts) for part in parts]


def pick(rnd, colours, last):
    return rnd.choice([c for c in colours if c != last])


def halfstone(p):
    """The curb post, and the one shape people should remember of this world: a boundary stone split in two.

    One half is cut square and the other grew round, for the two sides that meet here. The cleft shows from above.
    """
    deep, cleft, wide, foot, top = .6, .2, .78, .36, 1.05
    p.prism(rect(-wide - .1, wide + .1, -deep - .1, deep + .1), -.5, foot, CURBS[1], .08)
    p.prism(rect(-cleft - .05, cleft + .05, -deep + .1, deep - .1), foot - .1, foot + .03, JOINT)
    lean = .13  # the halves lean towards each other like two hands
    p.prism(rect(-wide, -cleft, -deep, deep), foot - .1, top, POST, .1, lean=(lean, .9))
    turns = [pi * (i / 10 - .5) for i in range(11)]
    p.prism([(cleft + (wide - cleft) * cos(t), deep * sin(t)) for t in turns], foot - .1, top, POST, .1, lean=(-lean, .9))


def road(p):
    """From x = 0 to SECTION: three rows of large worn slabs and the curbs."""
    rnd = random.Random(5)
    p.prism(rect(-.01, SECTION + .01, -LANE - .1, LANE + .1), -.2, -.1, JOINT, ends=False)
    gap = .04
    for y0, y1, count, shift in ((-LANE, -2.1, 6, 2.0), (-2.1, 1.9, 5, 5.6), (1.9, LANE, 6, 5.2)):
        x, colour, wobble = -shift, None, [rnd.uniform(-.07, .07) for _ in range(2)]
        first = wobble
        sizes = lengths(rnd, count, .2)
        for i, size in enumerate(sizes):
            ends = first if i == count - 1 else [rnd.uniform(-.07, .07) for _ in range(2)]
            colour = pick(rnd, STONES, colour)
            outline = [(x + gap + wobble[0], y0 + gap), (x + size - gap + ends[0], y0 + gap),
                       (x + size - gap + ends[1], y1 - gap), (x + gap + wobble[1], y1 - gap)]
            top = rnd.uniform(-.03, 0)
            for turn in (0, SECTION):
                if x + turn < SECTION + .1:
                    p.prism([(u + turn, v) for u, v in outline], -.15, top, colour, .05, clip=SECTION)
            x, wobble = x + size, ends
    for side in (-1, 1):
        x, colour = 0, None
        for size in lengths(rnd, 11, .15):
            colour = pick(rnd, CURBS, colour)
            p.prism(rect(x + .04, x + size - .04, side * CURB - .5, side * CURB + .5), -.5, rnd.uniform(.28, .34), colour, .1)
            x += size
        p.prism(rect(0, SECTION, side * CURB - .42, side * CURB + .42), -.5, .1, JOINT, ends=False)


def bridge(p):
    """Origin in the middle. The ends run on into the banks, so nothing shows between the two."""
    end, foot, half, rise = 9.0, -8.5, 4.7, 6.5
    steps = 18
    arch = [(half * cos(pi * i / steps), foot + rise * sin(pi * i / steps)) for i in range(steps + 1)]
    # One body, built from pieces beside and above the arch so that every face is simple.
    outline = [(-end, foot), (-end, -.5), (end, -.5), (end, foot), *arch]
    p.prism(outline, -6.9, 6.9, BRIDGE, 0, upright=True, ends=False)
    for side in (-1, 1):
        y0, y1 = sorted((side * 6.7, side * 7.15))
        stones = 9
        for i in range(stones):  # the ring of the arch, with a taller keystone
            a, b = (pi * (i + t) / stones for t in (.02, .98))
            thick = 1.25 if i == stones // 2 else .95
            points = [(half * cos(t), foot + rise * sin(t)) for t in (a, (a + b) / 2, b)]
            outer = [((half + thick) * cos(t), foot + (rise + thick) * sin(t)) for t in (b, (a + b) / 2, a)]
            p.prism(points + outer, y0, y1, POST if i == stones // 2 else CURBS[i % 2], .07, upright=True)
        p.prism(rect(-end, end, side * 7 - .25, side * 7 + .25), -.75, -.3, BRIDGE_DARK, .08)
        for x0, x1 in ((-10.5, -5.3), (-5.3, 0), (0, 5.3), (5.3, 10.5)):  # parapets: a few heavy blocks over the curb
            p.prism(rect(x0 + .04, x1 - .04, *sorted((side * 6.02, side * 7.12))), -.5, .75, CURBS[x0 in (-5.3, 5.3)], .14)


PIECES = {"field-road": road, "field-bridge": bridge, "field-post": halfstone}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = {}
    for name, make in PIECES.items():
        piece = Piece()
        make(piece)
        objects[name] = piece.finish(name)
    for name, obj in objects.items():
        for other in objects.values():
            other.hide_render = other is not obj
        print(name, sum(len(f.vertices) - 2 for f in obj.data.polygons), "triangles")
        export(os.path.join(OUT, name, name + ".glb"), kind="prop")
    if len(sys.argv) > 1:
        slot = bpy.data.collections.new("road")
        posts = [("field-post", side * x, y) for x in (10.5, 24.5) for side in (-1, 1) for y in (-6.95, 6.95)]  # as in road.ts
        for name, x, y in (("field-road", -SECTION, 0), ("field-road", 0, 0), ("field-bridge", 0, 0), *posts):
            copy = objects[name].copy()
            copy.hide_render = False
            copy.location = (x, y, 0)
            slot.objects.link(copy)
        bpy.data.libraries.write(sys.argv[1], {slot}, compress=True)


if __name__ == "__main__":
    main()
