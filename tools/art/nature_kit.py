"""Shapes, colours and shading that every nature unit shares.

Import this from the script that builds a unit, such as `nature_tank.py`:

    unit = Creature('nature-tank')
    unit.leaf([(0, 0, 1), (1, 0, 1.4), (2, 0, 1)], width=0.4, up=(0, 0, 1))
    unit.body([limb([(0, 0, 0), (0, 0, 1)], [0.2, 0.1])], triangles=800)
    unit.finish()

Build the creature facing +X with Z up, in any scale. `finish` turns it to face
-Y, scales it to its height in metres, and bakes soft shadows into the vertex
colours. Needs `pip install bpy==5.3.1` and Python 3.13.
"""

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402

# Linear colours. The art guide lists them as sRGB.
DEEP_JADE = (0.009, 0.150, 0.075)
JADE = (0.036, 0.434, 0.195)
TIP = (0.723, 0.863, 0.352)
PLUM = (0.085, 0.030, 0.056)
BLOSSOM = (1.0, 0.078, 0.392)

SURFACE, LIGHT = 0, 1

# Cross-section of a leaf, across its width: (side, height, thickness). It has a
# raised keel, a crisp bevelled edge wide enough to glow, and a plain underside.
LEAF_SECTION = (
    (0.89, 0.0, 0.55),
    (0.45, 0.02, 0.95),
    (0.0, 0.09, 1.0),
    (-0.45, 0.02, 0.95),
    (-0.89, 0.0, 0.55),
    (-1.0, 0.0, -0.35),
    (0.0, 0.0, -1.0),
    (1.0, 0.0, -0.35),
)


def blend(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smooth(low, high, t):
    t = min(1.0, max(0.0, (t - low) / (high - low)))
    return t * t * (3 - 2 * t)


def curve(points, count):
    """Evenly spaced samples of a Catmull-Rom spline through the points."""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for u in np.linspace(0, len(p) - 3, count):
        i = min(int(u), len(p) - 4)
        a, b, c, d = p[i : i + 4]
        f = u - i
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3))
    return np.array(out)


def directions(points):
    d = np.gradient(points, axis=0)
    return d / np.linalg.norm(d, axis=1)[:, None]


def petal(t):
    """Outline of a petal: a quick shoulder, a full belly and a pointed tip."""
    if t < 0.36:
        return ((t / 0.36 + 0.18) / 1.18) ** 0.7
    return (1 - ((t - 0.36) / 0.64) ** 2) ** 0.7


def scythe(t):
    """Outline of a blade: widest near a third of its length, then a long taper."""
    return (0.45 + 0.55 * math.sin(min(1, t / 0.36) * math.pi / 2)) * (1 - t**2.2) ** 0.9


def turned(pivot, yaw=0.0, nod=0.0, scale=1.0, shift=(0, 0, 0)):
    """Moves a head on its neck: turns it sideways, nods it down and resizes it, in radians and shares."""
    pivot, shift = np.array(pivot, float), np.array(shift, float)
    c, s, cn, sn = math.cos(yaw), math.sin(yaw), math.cos(nod), math.sin(nod)
    turn = scale * np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ np.array([[cn, 0, sn], [0, 1, 0], [-sn, 0, cn]])
    return lambda p: pivot + shift + turn @ (np.array(p, float) - pivot)


def leg_bones(name, parent, side, path, ball):
    """Three bones for a leg, from its hip, knee and ankle to the ball of the foot."""
    side = "_L" if side > 0 else "_R"
    upper, lower, foot = (f"{name}_{part}{side}" for part in ("upper", "lower", "foot"))
    return {upper: (parent, path[0], path[1]), lower: (upper, path[1], path[2]), foot: (lower, path[2], ball)}


class Mesh:
    """Vertices, faces, and a colour and material for each."""

    def __init__(self):
        self.vertices, self.faces, self.colours, self.materials, self.bones = [], [], [], [], []

    def add(self, vertices, faces, colours, materials, bone=None):
        start = len(self.vertices)
        self.vertices += [tuple(map(float, v)) for v in vertices]
        self.faces += [tuple(i + start for i in f) for f in faces]
        self.colours += colours
        self.materials += materials
        self.bones += [bone] * len(vertices)

    def to_object(self, name, materials=()):
        data = bpy.data.meshes.new(name)
        for material in materials:
            data.materials.append(material)
        data.from_pydata(self.vertices, [], self.faces)
        data.polygons.foreach_set("material_index", self.materials)
        layer = data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", [c for colour in self.colours for c in (*colour, 1.0)])
        obj = bpy.data.objects.new(name, data)
        for bone in sorted({b for b in self.bones if b}):
            obj.vertex_groups.new(name=bone).add([i for i, b in enumerate(self.bones) if b == bone], 1.0, "REPLACE")
        bpy.context.scene.collection.objects.link(obj)
        return obj


def tube(points, radii, rings=8, sides=8, flat=1.0, up=(0.13, 0.02, 1.0)):
    """A tapered round shape along a curve, closed at both ends."""
    centre = curve(points, rings)
    radius = np.maximum(curve([(r, 0, 0) for r in radii], rings)[:, 0], 0.002)
    ahead = directions(centre)
    side = np.cross(up, ahead[0])
    vertices = []
    for i in range(rings):
        side = side - ahead[i] * side.dot(ahead[i])
        side = side / np.linalg.norm(side)
        top = np.cross(ahead[i], side)
        for j in range(sides):
            a = 2 * math.pi * j / sides
            vertices.append(centre[i] + radius[i] * (side * math.cos(a) + top * math.sin(a) * flat))
    faces = [
        (i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j)
        for i in range(rings - 1)
        for j in range(sides)
    ]
    faces += [tuple(range(sides))[::-1], tuple(range((rings - 1) * sides, rings * sides))]
    return vertices, faces


def limb(points, radii, strands=5, twist=0.6, flat=1.0):
    """A limb of twisted strands round a core, which looks like muscle grown from stems."""
    count = 28
    centre = curve(points, count)
    radius = curve([(r, 0, 0) for r in radii], count)[:, 0]
    ahead = directions(centre)
    side = np.cross((0.13, 0.02, 1.0) if abs(ahead[0][2]) < 0.8 else (1.0, 0.1, 0.05), ahead[0])
    offsets = []
    for i in range(count):
        side = side - ahead[i] * side.dot(ahead[i])
        side = side / np.linalg.norm(side)
        offsets.append((side, np.cross(ahead[i], side)))
    shapes = [tube(centre[::3], radius[::3] * 0.74, 24, 16)]
    for n in range(strands):
        path = []
        for i in range(count):
            a = 2 * math.pi * n / strands + twist * i / (count - 1)
            out = offsets[i][0] * math.cos(a) + offsets[i][1] * math.sin(a) * flat
            path.append(centre[i] + out * radius[i] * 0.55)
        shapes.append(tube(path[::3], radius[::3] * 0.5, 24, 12))
    return shapes


class Creature:
    """One unit. `bones` maps a name to (parent, start, end), parents first. Leaves, horns and eyes
    follow the bone named in `bone`, and the body follows the bones nearest to it.
    """

    def __init__(self, name):
        self.name = name
        self.skin = Mesh()
        self.parts = []
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.surface, self.light = self._materials()
        self.move = lambda p: p
        self.bones = {}
        self.bone = None

    @staticmethod
    def _materials():
        surface = bpy.data.materials.new("nature-surface")
        light = bpy.data.materials.new("nature-light")
        for material in (surface, light):
            material.use_nodes = True
        nodes, links = surface.node_tree.nodes, surface.node_tree.links
        shader = nodes["Principled BSDF"]
        shader.inputs["Roughness"].default_value = 0.6
        colour = nodes.new("ShaderNodeVertexColor")
        colour.layer_name = "Color"
        links.new(colour.outputs["Color"], shader.inputs["Base Color"])
        shader = light.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = (*(0.4 * c for c in BLOSSOM), 1)
        shader.inputs["Emission Color"].default_value = (*BLOSSOM, 1)
        shader.inputs["Emission Strength"].default_value = 1.0
        return surface, light

    def _add(self, vertices, faces, colours, materials):
        self.skin.add([self.move(np.array(v, float)) for v in vertices], faces, colours, materials, self.bone)

    def leaf(self, points, width, up, outline=petal, thickness=0.05, cup=-0.3, rings=10,
             green=(0.05, 0.45), tip=0.72, glow=None, glow_side=0, tone=1.0):
        """A thick leaf along a curve. Its top faces `up`.

        cup      how far the edges bend towards the top, as a share of the width
        green    where along the leaf deep jade becomes jade; `tip` is where yellow-green starts
        tone     below 1 darkens the leaf, to rank it under a brighter one
        glow     (from, to) along the leaf where the edge is lit; glow_side -1 or 1 lights one edge
        """
        even = np.linspace(0, 1, rings + 1)
        steps = list(0.45 * even + 0.55 * (0.5 - 0.5 * np.cos(math.pi * even)))  # closer together where the outline bends
        fine = curve(points, 101)
        ahead_fine = directions(fine)
        count = len(LEAF_SECTION)
        vertices, colours = [], []
        for t in steps:
            k = min(100, round(t * 100))
            ahead = ahead_fine[k]
            side = np.cross(up, ahead)
            side = side / np.linalg.norm(side)
            top = np.cross(ahead, side)
            half = max(0.004, width * outline(min(t, 1)))
            thick = thickness * min(1.0, 2.2 * half / width)
            base = blend(blend(DEEP_JADE, JADE, smooth(*green, t)), TIP, smooth(tip, 1, t))
            base = tuple(tone * c for c in base)
            for across, keel, height in LEAF_SECTION:
                lift = height * thick + (cup * across**2 + keel * (1 - t)) * half
                vertices.append(fine[k] + side * across * half + top * lift)
                edge = abs(across) == 1.0
                under = height == -1.0
                colours.append(blend(base, TIP, 0.45) if edge else blend(base, DEEP_JADE, 0.7) if under else base)
        faces, materials = [], []
        for i in range(len(steps) - 1):
            middle = (steps[i] + steps[i + 1]) / 2
            for j in range(count):
                a, b = i * count + j, i * count + (j + 1) % count
                faces.append((a, b, b + count, a + count))
                lit = glow and glow[0] < middle < glow[1] and (
                    (j == 4 and glow_side <= 0) or (j == 7 and glow_side >= 0)
                )
                materials.append(LIGHT if lit else SURFACE)
        last = (len(steps) - 1) * count
        faces += [tuple(range(count))[::-1], tuple(range(last, last + count))]
        self._add(vertices, faces, colours, materials + [SURFACE, SURFACE])

    def horn(self, points, radii, rings=9, sides=7, start=PLUM, end=TIP, change=(0.0, 0.4)):
        vertices, faces = tube(points, radii, rings, sides)
        colours = [blend(start, end, smooth(*change, i / (rings - 1))) for i in range(rings) for _ in range(sides)]
        self._add(vertices, faces, colours, [SURFACE] * len(faces))

    def eye(self, back, front, size, up):
        """A narrow lit almond between two points."""
        middle = (np.array(back, float) + np.array(front, float)) / 2 + np.array(up, float) * size * 0.3
        vertices, faces = tube([back, middle, front], [size * 0.25, size, 0.004], 5, 6)
        self._add(vertices, faces, [BLOSSOM] * len(vertices), [LIGHT] * len(faces))

    def bulb(self, centre, radius, rings=7, sides=10):
        """A round lit seed."""
        angles = np.linspace(0.12, math.pi - 0.12, rings)
        vertices = [
            np.array(centre) + radius * np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), -math.cos(a)])
            for a in angles
            for b in np.linspace(0, 2 * math.pi, sides, endpoint=False)
        ]
        _, faces = tube([(0, 0, 0), (0, 0, 1)], [1, 1], rings, sides)
        self._add(vertices, faces, [BLOSSOM] * len(vertices), [LIGHT] * len(faces))

    def body(self, shapes, triangles, voxel, colour=PLUM):
        """Fuses limbs into one skin, then keeps its smooth shading on far fewer triangles."""
        dense = Mesh()
        for vertices, faces in shapes:
            dense.add([self.move(np.array(v, float)) for v in vertices], faces, [colour] * len(vertices), [SURFACE] * len(faces))
        source = dense.to_object("dense", (self.surface,))
        self._apply(source, "REMESH", mode="VOXEL", voxel_size=voxel, use_smooth_shade=True)
        self._apply(source, "SMOOTH", factor=0.6, iterations=3)
        light = source.copy()
        light.data = source.data.copy()
        bpy.context.scene.collection.objects.link(light)
        source.data.calc_loop_triangles()
        self._apply(light, "DECIMATE", ratio=triangles / len(source.data.loop_triangles))
        self._apply(light, "DATA_TRANSFER", object=source, use_loop_data=True,
                    data_types_loops={"CUSTOM_NORMAL"}, loop_mapping="POLYINTERP_NEAREST")
        # Ridges lighter, grooves darker: compare each point with the smoothed skin around it.
        tree = BVHTree.FromObject(source, bpy.context.evaluated_depsgraph_get())
        layer = light.data.color_attributes.get("Color")
        if layer:
            light.data.color_attributes.remove(layer)
        layer = light.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for i, vertex in enumerate(light.data.vertices):
            near = [p[0] for p in tree.find_nearest_range(vertex.co, voxel * 5)]
            centre = sum(near, Vector()) / max(1, len(near))
            ridge = (vertex.co - centre).dot(vertex.normal) / voxel
            layer.data[i].color = (*(c * min(2.0, max(0.5, 0.55 + 0.9 * ridge)) for c in colour), 1)
        bpy.data.objects.remove(source)
        self._follow_bones(light)
        self.parts.append(light)

    def _follow_bones(self, obj, most=3):
        """Weights each body vertex to its nearest bones. Bones that only carry leaves are left out."""
        names = [n for n in self.bones if n != "root" and not n.startswith(("mane", "blade", "burr"))]
        if not names:
            return
        points = np.array([v.co for v in obj.data.vertices])
        near = []
        for name in names:
            start, end = (np.array(p, float) for p in self.bones[name][1:])
            along = np.clip((points - start) @ (end - start) / ((end - start) @ (end - start)), 0, 1)
            near.append(np.linalg.norm(points - start - along[:, None] * (end - start), axis=1))
        weight = (np.array(near).T + 0.02) ** -4.0
        weight[weight < np.sort(weight, axis=1)[:, [-most]]] = 0
        weight /= weight.sum(axis=1)[:, None]
        weight[weight < 0.04] = 0
        weight /= weight.sum(axis=1)[:, None]
        for n, name in enumerate(names):
            group = obj.vertex_groups.new(name=name)
            for i in np.nonzero(weight[:, n])[0]:
                group.add([int(i)], float(weight[i, n]), "REPLACE")

    def _skeleton(self, obj, place):
        """Adds the armature, with its bones moved the same way as the model."""
        data = bpy.data.armatures.new(self.name + "-skeleton")
        rig = bpy.data.objects.new(self.name + "-skeleton", data)
        bpy.context.scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode="EDIT")
        for name, (parent, start, end) in self.bones.items():
            bone = data.edit_bones.new(name)
            bone.head, bone.tail = place(start), place(end)
            bone.parent = data.edit_bones[parent] if parent else None
        bpy.ops.object.mode_set(mode="OBJECT")
        obj.parent = rig
        obj.modifiers.new("skeleton", "ARMATURE").object = rig
        return rig

    @staticmethod
    def _apply(obj, kind, **settings):
        modifier = obj.modifiers.new(kind, kind)
        for key, value in settings.items():
            setattr(modifier, key, value)
        with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
            bpy.ops.object.modifier_apply(modifier=modifier.name)

    def finish(self, height):
        """Joins everything, sets the size and facing, and bakes soft shadows into the colours."""
        leaves = self.skin.to_object("leaves", (self.surface, self.light))
        with bpy.context.temp_override(object=leaves, active_object=leaves, selected_objects=[leaves], selected_editable_objects=[leaves]):
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48))
        parts = [leaves, *self.parts]
        with bpy.context.temp_override(object=leaves, active_object=leaves, selected_objects=parts, selected_editable_objects=parts):
            bpy.ops.object.join()
        obj = leaves
        points = np.array([v.co for v in obj.data.vertices])
        low, high = points.min(0), points.max(0)
        scale = height / (high[2] - low[2])
        obj.rotation_euler = (0, 0, -math.pi / 2)
        obj.scale = (scale,) * 3
        obj.location = (0, 0, -low[2] * scale)
        with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj], selected_editable_objects=[obj]):
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        self._shadows(obj, reach=height * 0.35)
        obj.name = obj.data.name = self.name
        obj.data.calc_loop_triangles()
        size = np.ptp(np.array([v.co for v in obj.data.vertices]), axis=0)
        print(f"{self.name}: {len(obj.data.loop_triangles)} triangles, {size[1]:.2f} m long, {size[0]:.2f} m wide, {size[2]:.2f} m tall")
        self.objects = [obj]
        if self.bones:
            self.objects.append(self._skeleton(obj, lambda p: (p[1] * scale, -p[0] * scale, (p[2] - low[2]) * scale)))
        return obj

    @staticmethod
    def _shadows(obj, reach, rays=64):
        tree = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
        golden = math.pi * (3 - math.sqrt(5))
        sphere = [
            Vector((math.sqrt(1 - z * z) * math.cos(i * golden), math.sqrt(1 - z * z) * math.sin(i * golden), z))
            for i in range(rays)
            for z in [1 - 2 * (i + 0.5) / rays]
        ]
        layer = obj.data.color_attributes["Color"]
        for vertex, colour in zip(obj.data.vertices, layer.data):
            start = vertex.co + vertex.normal * reach * 0.02
            open_sky = total = 0.0
            for ray in sphere:
                facing = ray.dot(vertex.normal)
                if facing > 0.05:
                    distance = tree.ray_cast(start, ray, reach)[3]
                    total += facing
                    open_sky += facing if distance is None else facing * (distance / reach) ** 0.5 * 0.7
            shade = 0.30 + 0.70 * smooth(0.0, 0.85, open_sky / total)
            colour.color = (*(c * shade for c in colour.color[:3]), 1)

    def save(self, glb, blend=None, slot=None):
        """Writes the model for the game, and optionally a .blend for the shared scene."""
        export(glb)
        if blend:
            collection = bpy.data.collections.new(slot)
            for obj in self.objects:
                collection.objects.link(obj)
            bpy.data.libraries.write(blend, {collection}, compress=True)
