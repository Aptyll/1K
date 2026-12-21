"""Builds rendering-check.glb, which uses every material feature of the renderer.

    python tools/art/rendering-check.py

Needs `pip install bpy numpy`. The raised F on the block reads correctly on its
left half and is mirrored on its right half, because the halves share a texture.
It must look raised, not sunken, on both.
"""

import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(HERE)
from export_glb import export  # noqa: E402

OUTPUT = os.path.join(HERE, "../../src/modules/rendering/content/rendering-check/rendering-check.glb")
SIZE = 512


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def box(x, y, cx, cy, w, h):
    """Signed distance in texels to a box: negative inside."""
    dx, dy = np.abs(x - cx) - w / 2, np.abs(y - cy) - h / 2
    return np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0)


def image(name, pixels, color):
    """Pixels are rows from the bottom up, in display values."""
    height, width = pixels.shape[:2]
    img = bpy.data.images.new(name, width, height, alpha=True)
    img.colorspace_settings.name = "sRGB" if color else "Non-Color"
    img.pixels.foreach_set(pixels.astype(np.float32).ravel())
    img.pack()
    return img


def with_alpha(rgb, alpha=None):
    return np.dstack([rgb, np.ones(rgb.shape[:2]) if alpha is None else alpha])


def plate_textures():
    y, x = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    letter = np.minimum.reduce([box(x, y, 180, 256, 40, 260), box(x, y, 250, 366, 180, 40), box(x, y, 230, 266, 140, 40)])
    raised = 1 - smooth(-6, 6, letter)
    groove = 1 - smooth(5, 11, np.abs(box(x, y, 256, 256, 440, 440)))
    bolts = np.zeros_like(x)
    for bx in (76, 436):
        for by in (76, 436):
            bolts += np.clip(1 - (np.hypot(x - bx, y - by) / 18) ** 2, 0, 1) ** 0.5
    height = raised * 7 - groove * 7 + bolts * 8
    lamp = 1 - smooth(-1, 1, box(x, y, 360, 180, 90, 26))

    dy, dx = np.gradient(height)
    normal = np.dstack([-dx, -dy, np.ones_like(dx)])
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)

    shell, paint, frame = (np.array(c) / 255 for c in ((239, 230, 214), (217, 96, 31), (43, 48, 58)))
    color = shell + (paint - shell) * raised[..., None]
    color = color + (frame - color) * np.clip(groove + lamp, 0, 1)[..., None]
    metal = np.clip(bolts * 4, 0, 1)
    color = color + (np.array([0.75, 0.74, 0.72]) - color) * metal[..., None]
    occlusion = 1 - 0.6 * groove
    rough = 0.55 - 0.3 * raised + 0.2 * groove
    rough = rough + (0.3 - rough) * metal
    glow = np.array([1.0, 0.63, 0.17]) * lamp[..., None]
    return (
        image("plate-color", with_alpha(color), True),
        image("plate-orm", with_alpha(np.dstack([occlusion, rough, metal])), False),
        image("plate-normal", with_alpha(normal * 0.5 + 0.5), False),
        image("plate-glow", with_alpha(glow), True),
    )


def leaf_texture():
    y, x = (np.mgrid[0:256, 0:256] + 0.5) / 256
    width = 0.4 * np.sin(np.pi * np.clip(y, 0, 1)) ** 0.8
    alpha = 1 - smooth(-0.006, 0.006, np.abs(x - 0.5) - width)
    vein = np.maximum(1 - smooth(0.008, 0.02, np.abs(x - 0.5)), 1 - smooth(0.0, 0.12, np.abs((y * 7 - np.abs(x - 0.5) * 6) % 1 - 0.5)))
    base, tip = np.array([63, 163, 95]) / 255, np.array([203, 224, 106]) / 255
    color = base + (tip - base) * np.clip(vein * 0.4 + smooth(0.6, 1, y) * 0.7, 0, 1)[..., None]
    return image("leaf-color", with_alpha(color, alpha), True)


def material(name, color=(1, 1, 1), metallic=0.0, roughness=0.5, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Alpha"].default_value = alpha
    return mat, mat.node_tree, shader


def texture(tree, img, scale=1):
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = img
    if scale != 1:
        mapping = tree.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (scale, scale, 1)
        tree.links.new(tree.nodes.new("ShaderNodeTexCoord").outputs["UV"], mapping.inputs["Vector"])
        tree.links.new(mapping.outputs["Vector"], node.inputs["Vector"])
    return node


def plate_material(name, images, scale=1, glow=4.0):
    mat, tree, shader = material(name)
    color, orm, normal, lamp = (texture(tree, img, scale) for img in images)
    split = tree.nodes.new("ShaderNodeSeparateColor")
    bump = tree.nodes.new("ShaderNodeNormalMap")
    tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    tree.links.new(orm.outputs["Color"], split.inputs["Color"])
    tree.links.new(split.outputs["Green"], shader.inputs["Roughness"])
    tree.links.new(split.outputs["Blue"], shader.inputs["Metallic"])
    tree.links.new(normal.outputs["Color"], bump.inputs["Color"])
    tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    tree.links.new(lamp.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = glow
    return mat


def add_mesh(name, verts, faces, uvs, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new(name="UVMap")
    for loop, uv in zip(layer.data, (uv for face in uvs for uv in face)):
        loop.uv = uv
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def block(mat):
    """A box whose front and top show the plate twice, the second time mirrored."""
    w, d, h = 1.0, 0.45, 1.0
    v = [(x, y, z) for z in (0, h) for y in (-d, d) for x in (-w, 0, w)]
    # Counted from the front left, bottom to top.
    faces = [(0, 1, 7, 6), (1, 2, 8, 7), (6, 7, 10, 9), (7, 8, 11, 10), (2, 5, 11, 8), (3, 0, 6, 9), (5, 4, 10, 11), (4, 3, 9, 10)]
    plain, mirrored = [(0, 0), (1, 0), (1, 1), (0, 1)], [(1, 0), (0, 0), (0, 1), (1, 1)]
    obj = add_mesh("block", v, faces, [plain, mirrored, plain, mirrored, plain, plain, plain, plain], mat)
    obj.location = (0, 0.55, 0.12)
    return obj


def sphere(name, x, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.32, location=(x, -0.6, 0.44))
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    images = plate_textures()

    s = 1.6
    slab = [(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0), (-s, -s, 0.12), (s, -s, 0.12), (s, s, 0.12), (-s, s, 0.12)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    side = [(0, 0), (1, 0), (1, 0.04), (0, 0.04)]
    add_mesh("floor", slab, faces, [[(0, 0), (1, 0), (1, 1), (0, 1)]] + [side] * 4, plate_material("floor", images, scale=4, glow=0.0))
    block(plate_material("plate", images))

    sphere("paint", -1.15, material("paint", (0.69, 0.115, 0.014), roughness=0.25)[0])
    sphere("brass", -0.38, material("brass", (0.76, 0.5, 0.2), metallic=1, roughness=0.3)[0])
    sphere("matte", 0.38, material("matte", (0.86, 0.79, 0.67), roughness=0.9)[0])
    sphere("glass", 1.15, material("glass", (0.25, 0.55, 0.9), roughness=0.08, alpha=0.35)[0])

    leaf, tree, shader = material("leaf", roughness=0.6)
    leaf.use_backface_culling = False
    node = texture(tree, leaf_texture())
    # The exporter turns this comparison into a glTF cutout.
    cut = tree.nodes.new("ShaderNodeMath")
    cut.operation = "GREATER_THAN"
    cut.inputs[1].default_value = 0.5
    tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
    tree.links.new(node.outputs["Alpha"], cut.inputs[0])
    tree.links.new(cut.outputs["Value"], shader.inputs["Alpha"])
    for i in range(5):
        angle = math.radians(-50 + i * 25)
        base, up, out = (0.0, 0.55, 1.1), 0.75, 0.55
        side_x, side_y = math.cos(angle) * 0.2, math.sin(angle) * 0.2
        tip = (math.sin(angle) * out, 0.55 - math.cos(angle) * out * 0.4, base[2] + up * math.cos(angle * 0.6))
        verts = [(base[0] - side_x, base[1] - side_y, base[2]), (base[0] + side_x, base[1] + side_y, base[2]), (tip[0] + side_x, tip[1] + side_y, tip[2]), (tip[0] - side_x, tip[1] - side_y, tip[2])]
        add_mesh(f"leaf-{i}", verts, [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]], leaf)


if __name__ == "__main__":
    build()
    export(OUTPUT)
