"""Builds the nature side of the lane for the game: one .glb per piece. Where the plants stand is in the module's plants.json.

    pip install bpy==5.3.1 scipy scikit-image
    python tools/art/environment-nature/export.py                 # game files
    python tools/art/environment-nature/export.py --piece OUT.blend   # the 'lane-nature' piece of the shared scene
"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, "..")]
import bpy
import build
from export_glb import export
from scene import reset

MODULE = os.path.join(HERE, "..", "..", "..", "src", "modules", "environment-nature")

CURBS = [("curb", 6.5, 0), ("curb", -6.5, math.pi)]
YARDS = [("yard_far", 0, 0), ("yard_near", 0, 0)]
GROUND = dict(bridge=[("road", 0, 0), *CURBS], strip=[("road", 0, 0), *CURBS, *YARDS], strip_b=[("road_b", 0, 0), *CURBS, *YARDS])

def main():
    made = build.meshes(); reset(); parts = {k: build.light(m.build(k, 50), k) for k, m in made.items()}; scene = bpy.context.scene.collection; objects = {}
    for name, items in GROUND.items():  # one model per strip of land: with yards, or the bare road of the bridge
        copies = []
        for k, y, rot in items: o = parts[k].copy(); o.data = o.data.copy(); o.location.y = y; o.rotation_euler[2] = rot; scene.objects.link(o); copies.append(o)
        bpy.context.view_layer.update()
        with bpy.context.temp_override(active_object=copies[0], selected_editable_objects=copies): bpy.ops.object.join()
        o = copies[0]; o.name = name; scene.objects.unlink(o); objects[name] = o
    objects.update({k: o for k, o in parts.items() if k not in ("road", "road_b", "curb", "yard_far", "yard_near")})
    if "--piece" in sys.argv:
        out = sys.argv[sys.argv.index("--piece") + 1]; col = bpy.data.collections.new("lane-nature"); plants = json.load(open(os.path.join(MODULE, "plants.json")))
        def put(n, x, z, heading=0, s=1): o = bpy.data.objects.new(n, objects[n].data); o.location = (x, -z, 0); o.rotation_euler[2] = heading; o.scale = (s,) * 3; col.objects.link(o)
        put("bridge", 3.5, 0); put("bank", 7, -13); put("bank", 7, 13)
        for i in range(1, 4):
            strip = i + 7; put("strip_b" if strip % 2 else "strip", 3.5 + 7 * i, 0)
            for name, x, z, heading, s in plants["strips"][strip % 4] + (plants["joints"][strip % 4] if i > 1 else []): put(name.replace("nature-", "").replace("-", "_"), 3.5 + 7 * i + x, z, heading, s)
        bpy.data.libraries.write(out, {col}, compress=True); return
    for k, o in objects.items():
        name = "nature-" + k.replace("_", "-"); scene.objects.link(o); export(os.path.join(MODULE, "content", name, name + ".glb")); scene.objects.unlink(o)

main()
