"""Finishes the .glb that Blender writes: baked materials, distance versions and clean names."""

import json
import struct

from . import ArtError
from .bake import Bake
from .gather import HEART_MARKER, plain_name

SLOTS = {"color": "baseColorTexture", "orm": "metallicRoughnessTexture"}


def _read(path: str) -> tuple[dict, bytearray]:
    with open(path, "rb") as file:
        data = file.read()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20 : 20 + length]), bytearray(data[28 + length :])


def _write(path: str, gltf: dict, binary: bytearray) -> None:
    binary += b"\0" * (-len(binary) % 4)
    gltf["buffers"] = [{"byteLength": len(binary)}]
    text = json.dumps(gltf, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as file:
        file.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(binary)))
        file.write(struct.pack("<I4s", len(text), b"JSON") + text)
        file.write(struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def _use(gltf: dict, extension: str) -> None:
    used = gltf.setdefault("extensionsUsed", [])
    if extension not in used:
        used.append(extension)


def _apply_bake(gltf: dict, binary: bytearray, baked: Bake) -> None:
    texture = {}
    for kind, path in baked.textures.items():
        with open(path, "rb") as file:
            data = file.read()
        binary += b"\0" * (-len(binary) % 4)
        view = {"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)}
        binary += data
        gltf["bufferViews"].append(view)
        gltf.setdefault("images", []).append({"name": kind, "mimeType": "image/webp", "bufferView": len(gltf["bufferViews"]) - 1})
        gltf.setdefault("samplers", [{"magFilter": 9729, "minFilter": 9987}])
        gltf.setdefault("textures", []).append(
            {"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(gltf["images"]) - 1}}}
        )
        _use(gltf, "EXT_texture_webp")
        gltf["extensionsRequired"] = ["EXT_texture_webp"]
        texture[kind] = {"index": len(gltf["textures"]) - 1}

    for index, material in enumerate(gltf["materials"]):
        values = baked.materials[material["name"]]
        surface = {
            "baseColorFactor": [*values.base_color, 1],
            "metallicFactor": values.metallic,
            "roughnessFactor": values.roughness,
        }
        surface |= {slot: texture[kind] for kind, slot in SLOTS.items() if kind in texture}
        new = {"name": material["name"], "pbrMetallicRoughness": surface}
        if material.get("doubleSided"):
            new["doubleSided"] = True
        if "orm" in texture:
            new["occlusionTexture"] = texture["orm"]
        if "normal" in texture:
            new["normalTexture"] = texture["normal"]
        brightest = max(values.emission)
        if brightest > 0.001:
            strength = max(1, brightest)
            new["emissiveFactor"] = [value / strength for value in values.emission]
            if strength > 1:
                _use(gltf, "KHR_materials_emissive_strength")
                new["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": strength}}
            if "emission" in texture:
                new["emissiveTexture"] = texture["emission"]
        gltf["materials"][index] = new


def _link_levels(gltf: dict, names: list[str], coverage: list[float]) -> None:
    """Moves the simpler versions out of the scene and names them on the full one (MSFT_lod)."""
    index = {node.get("name"): i for i, node in enumerate(gltf["nodes"])}
    full, *simpler = [index[name] for name in names]
    for holder in [*gltf["nodes"], *gltf["scenes"]]:
        key = "nodes" if "nodes" in holder else "children"
        if key in holder:
            holder[key] = [child for child in holder[key] if child not in simpler]
            if not holder[key]:
                del holder[key]
    gltf["nodes"][full]["extensions"] = {"MSFT_lod": {"ids": simpler}}
    gltf["nodes"][full]["extras"] = {"MSFT_screencoverage": coverage}
    _use(gltf, "MSFT_lod")


def _add_heart_marker(gltf: dict, centre: tuple[float, float, float], radius: float) -> None:
    x, y, z = centre
    gltf["nodes"].append({"name": HEART_MARKER, "translation": [x, z, -y], "scale": [radius] * 3})
    gltf["scenes"][gltf.get("scene", 0)]["nodes"].append(len(gltf["nodes"]) - 1)


def finish(
    path: str,
    model_id: str,
    level_names: list[str],
    coverage: list[float],
    baked: Bake | None,
    clips: list[str],
    uncolored: set[str],
    heart: tuple[tuple[float, float, float], float] | None = None,
) -> None:
    """`uncolored` names the materials that do not use the vertex colours of their mesh.
    `heart` is the centre and radius of a glowing heart in another model, in Blender's axes."""
    gltf, binary = _read(path)
    exported = [animation["name"] for animation in gltf.get("animations", [])]
    missing = [clip for clip in clips if clip not in exported]
    if missing:
        raise ArtError(f"Clips {', '.join(missing)} were not exported. A clip must move the bones of the model's own skeleton.")
    for primitive in (p for mesh in gltf["meshes"] for p in mesh["primitives"]):
        if gltf["materials"][primitive["material"]]["name"] in uncolored:
            primitive["attributes"].pop("COLOR_0", None)
    if baked:
        _apply_bake(gltf, binary, baked)
    if len(level_names) > 1:
        _link_levels(gltf, level_names, coverage)
    for material in gltf.get("materials", []):
        material["name"] = plain_name(material["name"])
    for number, name in enumerate(level_names):
        node = next(node for node in gltf["nodes"] if node.get("name") == name)
        node["name"] = gltf["meshes"][node["mesh"]]["name"] = f"{model_id}-lod{number}" if number else model_id
    if heart:
        _add_heart_marker(gltf, *heart)
    _write(path, gltf, binary)
