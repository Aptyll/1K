"""Builds the battlefield's model: the gorge under the bridge.

    python tools/art/battlefield.py            (needs `pip install bpy==5.3.1`, Python 3.13)

Blender axes: +X towards nature, -Y towards the camera, +Z up. The bridge crosses the gorge at the origin.
"""

import math
import os
import random
import sys

import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402

CONTENT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/modules/battlefield/content")
GORGE = 7.0  # half the width of the gorge
ROCK = "#6B6A62"  # the same on both banks: the land belongs to neither army


def linear(hex_color):
    channels = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


def rock():
    """One matte material. All colour comes from the vertices."""
    made = bpy.data.materials.new("rock")
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = 0.95
    source = made.node_tree.nodes.new("ShaderNodeVertexColor")
    source.layer_name = "Color"
    made.node_tree.links.new(source.outputs[0], shader.inputs["Base Color"])
    return made


def add(vertices, faces, colors):
    mesh = bpy.data.meshes.new("rock")
    mesh.from_pydata(vertices, [], faces)
    layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    layer.data.foreach_set("color", [c for color in colors for c in (*color, 1)])
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("rock", mesh))


def depth_color(top, z):
    """Rock fades into dark blue mist with depth, in the vertex colours, because the game has no fog."""
    mist = linear("#1B3550")
    fade = min(1, max(0, (-z - 1.5) / 11)) ** 0.8
    return tuple(c * (1 - fade) + m * 0.7 * fade for c, m in zip(linear(top), mist))


def crag(x, y, radius, top, color):
    """One big faceted cliff mass, wide at the foot."""
    sides, vertices, faces, colors = 7, [], [], []
    levels = [(top, 0.86), (top - 0.5, 1.0), (top - 4, 1.04), (top - 8, 1.16), (-21, 1.3)]
    offset = random.uniform(0, 6)
    wobble = [random.uniform(0.82, 1.18) for _ in range(sides)]
    for z, scale in levels:
        for i in range(sides):
            angle = 2 * math.pi * i / sides + offset
            r = radius * scale * wobble[i] * (1 + 0.10 * noise.noise(Vector((i * 1.7, z * 0.3, x))))
            vertices.append((x + r * math.cos(angle), y + r * math.sin(angle), z))
            colors.append(depth_color(color, z))
    for ring in range(len(levels) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((ring * sides + i, (ring + 1) * sides + i, (ring + 1) * sides + j, ring * sides + j))
    faces.append(list(range(sides)))
    add(vertices, faces, colors)


def gorge():
    """What shows under the bridge: a few big shapes sinking into mist, darker than anything on the lane."""
    random.seed(4)
    floor = [(-40, -70, -20), (40, -70, -20), (40, 80, -20), (-40, 80, -20)]
    mist = tuple(0.7 * c for c in linear("#1B3550"))
    add(floor, [(0, 1, 2, 3)], [mist] * 4)
    for y, radius, top in ((-24, 4.4, -7), (-11.5, 3.4, -9.5), (12, 3.8, -8), (24, 4.6, -5), (37, 5.2, -3)):
        crag(-GORGE - 0.6, y + random.uniform(-1, 1), radius, top, ROCK)
        crag(GORGE + 0.8, y + 4 + random.uniform(-1, 1), radius * 0.95, top - 1.5, ROCK)
    for x, top in ((-9, -2.5), (1, -6), (10, -3)):  # the head of the gorge closes the view
        crag(x, 50, 6.5, top, ROCK)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gorge()
    objects = list(bpy.context.scene.objects)
    material = rock()
    for item in objects:
        item.data.materials.append(material)
    with bpy.context.temp_override(active_object=objects[0], selected_editable_objects=objects):
        bpy.ops.object.join()
    objects[0].name = "field-gorge"
    print(f"{sum(len(p.vertices) - 2 for p in objects[0].data.polygons)} triangles")
    export(os.path.join(CONTENT, "field-gorge", "field-gorge.glb"))
