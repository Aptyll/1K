"""Exports a .blend as a .glb that follows the conventions in CONTRIBUTING.md.

    blender -b model.blend -P tools/art/export_glb.py -- src/modules/<module>/content/<id>/<id>.glb

A script that builds a model can call `export(path)` itself. In Blender, the
model stands on Z = 0 at the origin and faces -Y (the front view, numpad 1).
Objects hidden from rendering are left out.
"""

import os
import sys

import bpy

MAX_MB = 5


def export(path: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        use_renderable=True,
        export_cameras=False,
        export_lights=False,
        export_animation_mode="ACTIONS",
        export_draco_mesh_compression_enable=False,
    )
    megabytes = os.path.getsize(path) / 1024**2
    print(f"Exported {path} ({megabytes:.2f} MB)")
    if megabytes > MAX_MB:
        sys.exit(f"{path} is over the {MAX_MB} MB limit. Reduce its textures or triangles.")


if __name__ == "__main__":
    if "--" not in sys.argv or len(sys.argv) <= sys.argv.index("--") + 1:
        sys.exit("Say where to save it: blender -b model.blend -P export_glb.py -- <path>.glb")
    export(sys.argv[sys.argv.index("--") + 1])
