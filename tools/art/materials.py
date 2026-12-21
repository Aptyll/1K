"""Blender versions of the game's looks, so a model looks close to the game while you make it.

    import sys; sys.path.append("tools/art")
    from materials import look
    shell.data.materials.append(look("pearl-shell"))
    panel.data.materials.append(look("painted-metal", "#D9601F"))
    leaf.data.materials.append(look("leaf", "#FFFFFF", painted=True))    # colours from the mesh

The game picks its own shader by the material's name and takes the colour from Base Color. The
names are in src/contracts/material-names.json, and what each is for is in
src/modules/materials/README.md. The patterns, moving light and pearl colours only show in the game.
"""

import json
import os

import bpy

NAMES = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", "src", "contracts", "material-names.json")))

# Colour from the art guide, metallic, roughness, clear coat, glow, alpha.
DEFAULTS = {
    "standard": ("#EAE7EF", 0, 0.60, 0, 0, 1),
    "pearl-shell": ("#EAE7EF", 0, 0.42, 1.0, 0, 1),
    "dark-frame": ("#23242F", 0.35, 0.38, 0, 0, 1),
    "copper-trim": ("#C8794E", 1, 0.26, 0, 0, 1),
    "painted-metal": ("#D9601F", 0, 0.45, 0.7, 0, 1),
    "heart-glow": ("#FFA12B", 0, 0.60, 0, 1.0, 1),
    "lamp-glow": ("#8A78F0", 0, 0.60, 0, 1.0, 1),
    "light-shield": ("#8A78F0", 0, 0.60, 0, 0.8, 0.45),
    "bark": ("#4A2A3C", 0, 0.75, 0, 0, 1),
    "creature-bark": ("#4A2A3C", 0, 0.75, 0, 0, 1),
    "leaf": ("#3FA35F", 0, 0.50, 0.35, 0, 1),
    "foliage": ("#3FA35F", 0, 0.85, 0, 0, 1),
    "blossom-glow": ("#FF4FA8", 0, 0.60, 0, 1.0, 1),
    "ground-paved": ("#4B535E", 0, 0.90, 0, 0, 1),
    "ground-moss": ("#454F42", 0, 0.90, 0, 0, 1),
}

THIN = {"standard", "light-shield", "leaf", "foliage", "blossom-glow"}


def linear(color: str) -> tuple:
    channels = [int(color.lstrip("#")[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels) + (1.0,)


def look(name: str, color: str | None = None, painted: bool = False) -> bpy.types.Material:
    """A new material for one of the game's looks, in the given '#rrggbb' or its usual colour.

    With painted, the mesh's colour attribute called "Color" multiplies that colour. Use it for
    changes within a part, such as a pale leaf tip.
    """
    if name not in NAMES:
        raise ValueError(f'"{name}" is not a look. Choose from: {", ".join(NAMES)}')
    usual, metallic, roughness, coat, glow, alpha = DEFAULTS[name]
    base = linear(color or usual)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    inputs = material.node_tree.nodes["Principled BSDF"].inputs
    inputs["Base Color"].default_value = base
    if painted:
        nodes, links = material.node_tree.nodes, material.node_tree.links
        paint, multiply = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeMix")
        paint.layer_name = "Color"
        multiply.data_type, multiply.blend_type = "RGBA", "MULTIPLY"
        multiply.inputs["Factor"].default_value = 1
        multiply.inputs[6].default_value = base
        links.new(paint.outputs["Color"], multiply.inputs[7])
        links.new(multiply.outputs[2], inputs["Base Color"])
    inputs["Metallic"].default_value = metallic
    inputs["Roughness"].default_value = roughness
    inputs["Coat Weight"].default_value = coat
    inputs["Alpha"].default_value = alpha
    # Thin sheets show both sides. Closed shapes skip the inside, which is quicker to draw.
    material.use_backface_culling = name not in THIN
    if glow:
        inputs["Emission Color"].default_value = base
        inputs["Emission Strength"].default_value = glow
    return material
