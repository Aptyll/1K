"""An empty Blender scene with the kit's materials. Colour comes from the vertex colours in palette.py."""
import bpy
from palette import MATS

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name, (rough, coat) in MATS.items():
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; nt.links.new(a.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = rough
