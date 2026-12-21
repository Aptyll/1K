"""Builds the land of the game: one .glb per piece. Where they stand is in the module's scenery.json.

    pip install bpy==5.3.1 numpy scipy scikit-image
    python tools/art/environment-nature/export.py                     # game files
    python tools/art/environment-nature/export.py field-shrub         # only this one
    python tools/art/environment-nature/export.py --piece OUT.blend   # the 'land' piece of the shared scene
"""

import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
import bpy  # noqa: E402
import pieces  # noqa: E402
from export_glb import export  # noqa: E402

MODULE = os.path.join(HERE, "../../../src/modules/environment-nature")
#: What builds each model, and its most triangles.
MODELS = {
    "field-meadow": (pieces.meadow, 3000),
    "field-tree-large": (pieces.tree, 2000),
    "field-tree-medium": (lambda: pieces.tree(4.6, 3), 2000),
    "field-shrub": (pieces.shrub, 700),
    "field-rock": (pieces.rock, 160),
    "field-rock-small": (lambda: pieces.rock((0.8, 0.65, 0.55), 5), 100),
}


def shared_scene(path):
    """Both banks with everything on them, from the game's own files, for the benchmark's 'land' slot."""
    with open(os.path.join(MODULE, "scenery.json"), encoding="utf8") as file:
        scenery = json.load(file)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    land = bpy.data.collections.new("land")
    models = {}
    for name in MODELS:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODULE, "content", name, f"{name}.glb"))
        models[name] = next(o for o in set(bpy.data.objects) - before if o.type == "MESH" and "lod" not in o.name).data

    def put(name, x, z, heading, scale=1):
        item = bpy.data.objects.new(name, models[name])
        item.location, item.rotation_euler[2], item.scale = (x, -z, 0), heading, (scale,) * 3
        land.objects.link(item)

    put("field-meadow", 0, 0, 0)
    put("field-meadow", 0, 0, math.pi)
    for name, x, z, heading, scale in scenery:
        put(name, x, z, heading, scale)
        put(name, -x, z, -heading, scale)
    bpy.data.libraries.write(path, {land}, compress=True)


if __name__ == "__main__":
    if "--piece" in sys.argv:
        shared_scene(sys.argv[-1])
    else:
        for name in sys.argv[1:] or MODELS:
            build, triangles = MODELS[name]
            bpy.ops.wm.read_factory_settings(use_empty=True)
            build()
            export(os.path.join(MODULE, "content", name, f"{name}.glb"), kind="prop", triangles=triangles)
