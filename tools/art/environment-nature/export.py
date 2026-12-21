"""Builds the nature side of the lane for the game: one .glb per piece, and the dressing table.

    pip install bpy==5.3.1 scipy scikit-image
    python tools/art/environment-nature/export.py                 # game files
    python tools/art/environment-nature/export.py --piece OUT.blend   # the 'lane-nature' piece of the shared scene
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, "..")]
import bpy
import build, layout
from export_glb import export
from scene import reset

MODULE = os.path.join(HERE, "..", "..", "..", "src", "modules", "environment-nature")

def main():
    made = build.meshes(); reset(); objects = {k: build.light(m.build(k, 50), k) for k, m in made.items()}
    if "--piece" in sys.argv:
        out = sys.argv[sys.argv.index("--piece") + 1]; col = bpy.data.collections.new("lane-nature")
        for n, x, y, rot, s in layout.items(0, 24):
            o = bpy.data.objects.new(n, objects[n].data); o.location = (x, y, 0); o.rotation_euler[2] = rot; o.scale = (s,) * 3; col.objects.link(o)
        bpy.data.libraries.write(out, {col}, compress=True); return
    for k, o in objects.items():
        name = "nature-" + k.replace("_", "-"); bpy.context.scene.collection.objects.link(o)
        export(os.path.join(MODULE, "content", name, name + ".glb")); bpy.context.scene.collection.objects.unlink(o)
    rows = "\n".join(f"  ['nature-{n.replace('_', '-')}', {x:.2f}, {-y:.2f}, {rot % 6.2832:.2f}, {s:.2f}]," for n, x, y, rot, s in layout.dressing())
    with open(os.path.join(MODULE, "dressing.ts"), "w") as f:
        f.write(f"""/** Made by tools/art/environment-nature/export.py from layout.py. Do not edit by hand. */

/** Visual, x, z, heading and scale of the plants and rocks on one stretch of {layout.STRETCH} m. */
export const DRESSING: readonly (readonly [string, number, number, number, number])[] = [
{rows}
];
""")

main()
