"""Neutral review stage: soft key light, plain ground, close and game cameras."""
import math

import bpy
from mathutils import Vector


def reset(width, height, samples, bounces=4):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.use_denoising = True
    sc.cycles.denoising_prefilter = "FAST"
    sc.cycles.max_bounces = bounces
    sc.cycles.diffuse_bounces = 2
    sc.cycles.glossy_bounces = 2
    sc.cycles.caustics_reflective = False
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y = width, height
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.25
    w = bpy.data.worlds.new("sky")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.74, 0.95, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.55

    def sun(name, rot, energy, color, angle):
        d = bpy.data.lights.new(name, "SUN")
        d.energy, d.color, d.angle = energy, color, math.radians(angle)
        o = bpy.data.objects.new(name, d)
        o.rotation_euler = [math.radians(a) for a in rot]
        sc.collection.objects.link(o)
    sun("key", (38, 12, -28), 3.6, (1.0, 0.90, 0.76), 5)
    sun("rim", (-58, 0, 25), 1.1, (0.70, 0.82, 1.0), 12)
    return sc


def material(name, color, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    return m


def box(name, center, size, mat, bevel=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments = bevel, 3
    return o


def ground(pitch=1.26, width=1.5):
    """Lane slabs give the eye something fixed to judge foot contact against.

    The slab length equals one march cycle, so a one-cycle clip loops cleanly.
    """
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.03))
    bpy.context.object.data.materials.append(material("under", (0.035, 0.042, 0.055)))
    tones = [material(f"slab{i}", c) for i, c in enumerate([(0.071, 0.086, 0.111), (0.080, 0.097, 0.124)])]
    slabs = []
    for j in range(-3, 7):
        for i in range(-9, 13):
            slabs.append(box("slab", (i * pitch + (j % 2) * pitch / 2, j * width, -0.1), (pitch - 0.022, width - 0.022, 0.2), tones[j % 2], 0.015))
    # One object: far quicker to draw than hundreds.
    for o in slabs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = slabs[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()


def camera(target, distance, yaw, pitch, fov):
    """yaw 0 looks along +Y (robot marches left to right); pitch is downward."""
    cd = bpy.data.cameras.new("cam")
    cd.angle = math.radians(fov)
    o = bpy.data.objects.new("cam", cd)
    y, p = math.radians(yaw), math.radians(pitch)
    d = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    o.location = Vector(target) + d * distance
    o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o
