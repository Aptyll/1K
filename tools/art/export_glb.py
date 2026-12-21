"""Makes a checked, game-ready .glb from a Blender model. See README.md in this folder.

    blender -b model.blend -P tools/art/export_glb.py -- src/modules/<module>/content/<id>/<id>.glb --kind unit

Without Blender installed, `pip install bpy==5.3.1` and give the .blend first:

    python tools/art/export_glb.py model.blend src/modules/<module>/content/<id>/<id>.glb --kind unit

A script that builds a model can import `export` from this file. It leaves the open scene as it was.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402

from pipeline import ArtError  # noqa: E402
from pipeline.bake import bake as bake_look  # noqa: E402
from pipeline.bake import principled, remove_uvs  # noqa: E402
from pipeline.borrow import borrowed_scene  # noqa: E402
from pipeline.gather import find_heart_marker, find_rig, gather, join, open_collection  # noqa: E402
from pipeline.glb_file import finish  # noqa: E402
from pipeline.simplify import diameter, simplified, triangle_count  # noqa: E402

with open(os.path.join(HERE, "limits.json"), encoding="utf8") as _file:
    LIMITS = json.load(_file)

#: For each distance version, the shares of the triangles to try, fewest first, and its smallest part
#: compared to the whole model. Models of many separate parts fall to pieces at the lowest shares.
LEVELS = [((0.4, 0.6), 0.02), ((0.12, 0.2, 0.3), 0.05)]
#: A distance version has to look right up to this many pixels, or it would hardly ever be used.
SMALLEST_USEFUL = 60
#: Parts smaller than this share of the model become texture when --triangles simplifies it.
SMALLEST_PART = 0.02
#: A model this simple gains nothing from distance versions.
FEWEST_TRIANGLES = 300
#: A distance version is used once it strays less than one pixel on a screen this tall.
SCREEN_HEIGHT = 1080
TEXTURE_SIZE = 512

VISUAL = """import type {{ VisualDef }} from '@contracts';
import model from './{id}.glb?url';

export default {{ id: '{id}', kind: '{kind}', model }} satisfies VisualDef;
"""


def _kind_for(path: str, kind: str | None) -> str:
    """The kind in visual.ts beside the model, or the one given."""
    visual = os.path.join(os.path.dirname(path), "visual.ts")
    written = None
    if os.path.exists(visual):
        with open(visual, encoding="utf8") as file:
            written = re.search(r"\bkind: '(\w+)'", file.read())
    kind = kind or (written and written[1])
    if kind not in LIMITS["kinds"]:
        raise ArtError(f"Add --kind with one of: {', '.join(LIMITS['kinds'])}.")
    if written and written[1] != kind:
        raise ArtError(f"{visual} says this is a {written[1]}, not a {kind}.")
    return kind


def _triangles_for(kind: str, height: float) -> int:
    steps = LIMITS["kinds"][kind]["triangles"]
    return next((step["most"] for step in steps if height <= step["upToMetres"]), steps[-1]["most"])


def _readable(socket: bpy.types.NodeSocket) -> bool:
    """Whether the glTF exporter understands what is joined to a material's input."""
    if not socket.links:
        return True
    node = socket.links[0].from_node
    if node.bl_idname in ("ShaderNodeTexImage", "ShaderNodeVertexColor"):
        return True
    if node.bl_idname in ("ShaderNodeNormalMap", "ShaderNodeSeparateColor"):
        return _readable(node.inputs["Color"])
    # A picture or vertex colour times a plain colour.
    is_product = node.bl_idname == "ShaderNodeMix" and node.data_type == "RGBA" and node.blend_type == "MULTIPLY"
    return is_product and all(_readable(i) for i in node.inputs if i.enabled)


def _game_can_read(material: bpy.types.Material) -> bool:
    names = ("Base Color", "Metallic", "Roughness", "Emission Color", "Emission Strength", "Normal")
    return all(_readable(principled(material).inputs[name]) for name in names)


def _write_glb(path: str, levels: list[bpy.types.Object], rig: bpy.types.Object | None, baked: bool) -> None:
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj in levels or obj == rig)
    if rig:
        rig.hide_render = False
        rig.data.pose_position = "POSE"
        for level in levels:
            level.parent = rig
            level.modifiers.new("skeleton", "ARMATURE").object = rig
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        # Without a bake, only for materials with a Color Attribute node.
        export_vertex_color="ACTIVE" if baked else "MATERIAL",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=baked,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_skins=rig is not None,
        export_influence_nb=4,
        export_rest_position_armature=True,
        export_animations=rig is not None,
        export_animation_mode="ACTIONS",
        export_anim_slide_to_zero=True,
        export_draco_mesh_compression_enable=False,
    )


def export(
    path: str,
    kind: str | None = None,
    collection: str | None = None,
    look: str = "auto",
    texture_size: int = TEXTURE_SIZE,
    triangles: int | None = None,
) -> None:
    """Exports what is visible in the open scene, or raises ArtError and leaves any earlier file as it was.

    collection: show only this one first.
    look: "materials" keeps them as they are, which works for plain values and image textures.
        "colors" bakes them into vertex colours, and "textures" into images of `texture_size`.
        "auto" keeps materials that the game can read, and otherwise bakes vertex colours.
    triangles: simplify the model to about this many. Without it, to the most its kind and height allow.
    """
    path = os.path.abspath(path)
    model_id = os.path.splitext(os.path.basename(path))[0]
    folder = os.path.dirname(path)
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*\.glb", os.path.basename(path)):
        raise ArtError(f'"{os.path.basename(path)}" must be lower case with hyphens and end in .glb.')
    in_content = os.path.basename(os.path.dirname(folder)) == "content"
    if in_content and os.path.basename(folder) != model_id:
        raise ArtError(f"The file must be called {os.path.basename(folder)}.glb, like its folder.")
    kind = _kind_for(path, kind)

    if collection:
        open_collection(collection)
    with borrowed_scene():
        _export(path, model_id, kind, look, texture_size, triangles)

    visual = os.path.join(folder, "visual.ts")
    if in_content and not os.path.exists(visual):
        with open(visual, "w", encoding="utf8", newline="\n") as file:
            file.write(VISUAL.format(id=model_id, kind=kind))
        print(f"Wrote {visual}")
    print(f"Exported {path}")


def _export(path: str, model_id: str, kind: str, look: str, texture_size: int, triangles: int | None) -> None:
    rig = find_rig()
    clips = [action.name for action in bpy.data.actions] if rig else []
    if rig and not clips:
        print("note: the skeleton has no clips, so the model is exported in its current pose without it.")
        rig = None
    elif not rig and bpy.data.actions:
        print("note: animation is left out, because the model has no skeleton.")
    heart = find_heart_marker()
    parts = gather(rig)
    part_count = len(parts)
    detailed = join(parts, f"{model_id}-detailed")
    print(f"{part_count} parts, {triangle_count(detailed)} triangles")

    materials = [slot.material for slot in detailed.material_slots]
    readable = all(map(_game_can_read, materials))
    if look == "auto":
        look = "materials" if readable else "colors"
    elif look == "materials" and not readable:
        raise ArtError("Some materials use nodes that the game cannot read. Leave out --look, or use --look colors.")
    glowing = {
        index
        for index, shader in enumerate(map(principled, materials))
        if shader.inputs["Emission Strength"].links or shader.inputs["Emission Strength"].default_value > 0
    }
    triangles = triangles or _triangles_for(kind, detailed.dimensions.z)
    uses = {material.name: {node.bl_idname for node in material.node_tree.nodes} for material in materials}
    uses_images = any("ShaderNodeTexImage" in nodes for nodes in uses.values())
    uncolored = {name for name, nodes in uses.items() if "ShaderNodeVertexColor" not in nodes} if look == "materials" else set()
    if look == "materials" and not uses_images:
        remove_uvs(detailed)
    if triangle_count(detailed) > triangles:
        full, stray = simplified(detailed, model_id, triangles, SMALLEST_PART * diameter(detailed), glowing)
        print(f"Simplified to {triangle_count(full)} triangles, within {stray * 100:.1f} cm of the detailed model")
    else:
        full, stray = detailed.copy(), 0.0
        full.data = detailed.data.copy()
        full.name = full.data.name = model_id
        bpy.context.scene.collection.objects.link(full)

    with tempfile.TemporaryDirectory() as scratch:
        baked = None if look == "materials" else bake_look(detailed, full, texture_size if look == "textures" else None, stray, scratch)
        levels = [full]
        coverage = []
        if triangle_count(full) >= FEWEST_TRIANGLES:
            size = diameter(full)
            for number, (shares, smallest) in enumerate(LEVELS, 1):
                for share in shares:
                    count = round(triangle_count(full) * share)
                    level, apart = simplified(full, f"{model_id}-lod{number}", count, smallest * size, glowing)
                    pixels = size / max(1e-6, apart)
                    if pixels >= SMALLEST_USEFUL and triangle_count(level) < triangle_count(levels[-1]):
                        levels.append(level)
                        coverage.append(round(min(1.0, pixels / SCREEN_HEIGHT), 4))
                        break
                    bpy.data.objects.remove(level)
        draft = os.path.join(scratch, os.path.basename(path))
        _write_glb(draft, levels, rig, baked is not None)
        finish(draft, model_id, [level.name for level in levels], [*coverage, 0], baked, clips, uncolored, heart)
        if coverage:
            print("Simpler versions are used below " + " and ".join(f"{c * SCREEN_HEIGHT:.0f}" for c in coverage) + " pixels")

        checker = subprocess.run(
            ["node", os.path.join(HERE, "check-models.mjs"), "--kind", kind, draft], capture_output=True, text=True, encoding="utf8"
        )
        for what in baked.lost if baked else []:
            print(f"The game version loses {what}.")
        print(checker.stdout + checker.stderr)
        if checker.returncode:
            raise ArtError(f"{path} was not written. Fix the lines above and export again.")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        shutil.copyfile(draft, path)


def _main() -> None:
    parser = argparse.ArgumentParser(prog="export_glb.py", description="Makes a checked, game-ready .glb.")
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--") + 1 :]
    else:
        args = sys.argv[1:]
        parser.add_argument("blend", help="the .blend to open")
    parser.add_argument("path", help="where to save the .glb")
    parser.add_argument("--kind", choices=LIMITS["kinds"], help="needed until there is a visual.ts beside the model")
    parser.add_argument("--collection", help="export only this collection")
    parser.add_argument("--look", choices=("auto", "materials", "colors", "textures"), default="auto", help="what becomes of the materials")
    parser.add_argument("--texture-size", type=int, default=TEXTURE_SIZE, help=f"with --look textures, {TEXTURE_SIZE} unless given")
    parser.add_argument("--triangles", type=int, help="simplify to about this many, instead of the limit for its kind")
    options = vars(parser.parse_args(args))
    blend = options.pop("blend", None)
    try:
        if blend:
            if not os.path.exists(blend):
                raise ArtError(f"There is no file {blend}.")
            bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
            open_collection(options.pop("collection"))
        export(**options)
    except ArtError as error:
        sys.exit(f"STOPPED: {error}")


if __name__ == "__main__":
    _main()
