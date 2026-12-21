"""Bakes the look of the detailed model onto the game mesh, as vertex colours or as textures.

Each material keeps its own colour as a factor, and the colours or textures hold only what varies on
top of it. The model is therefore right with or without them, and materials stay separate.
"""

import json
import math
import os
from contextlib import contextmanager
from dataclasses import dataclass, field

import bpy
import numpy as np

from . import ArtError
from .gather import plain_name
from .simplify import diameter

LOOK_SAMPLES = 16
OCCLUSION_SAMPLES = 128
#: Texels painted beyond the edge of each piece, so that distant, blurred versions do not show gaps.
MARGIN = 6
#: Below this, there is nothing to see that the factor does not already show.
FAINTEST_DETAIL = 0.04
#: The colour of a material is this percentile, so that a few stray points do not set it.
BRIGHTEST = 98
#: How much of the shade in corners goes into vertex colours, which darken sunlight as well.
SHADE_IN_COLORS = 0.7
#: How far each corner is moved towards the middle of its triangle before it is measured.
INSET = 0.25
WEBP_QUALITY = 88
COLOR_LAYER = "look"
SHARED_LOOKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../src/contracts/material-names.json")


@dataclass
class BakedMaterial:
    base_color: list[float]
    metallic: float
    roughness: float
    #: Linear, and above 1 for bright lights.
    emission: list[float]


@dataclass
class Bake:
    materials: dict[str, BakedMaterial] = field(default_factory=dict)
    #: Path of each texture that has something to show: color, orm, normal, emission.
    textures: dict[str, str] = field(default_factory=dict)
    #: What the game version does not show, in words.
    lost: list[str] = field(default_factory=list)


def principled(material: bpy.types.Material) -> bpy.types.Node:
    output = material.node_tree and material.node_tree.get_output_node("CYCLES")
    links = output.inputs["Surface"].links if output else []
    if not links or links[0].from_node.bl_idname != "ShaderNodeBsdfPrincipled":
        raise ArtError(f'Material "{material.name}" must end in one Principled BSDF joined to the Material Output.')
    return links[0].from_node


def remove_uvs(obj: bpy.types.Object) -> None:
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])


def shared_looks() -> list[str]:
    """Material names that the game draws in its own way, once that list exists."""
    if not os.path.exists(SHARED_LOOKS):
        return []
    with open(SHARED_LOOKS, encoding="utf8") as file:
        return json.load(file)


def _constant(socket: bpy.types.NodeSocket) -> list[float]:
    value = socket.default_value
    return [value] * 3 if isinstance(value, float) else list(value[:3])


@contextmanager
def _showing(materials, source_of):
    """Makes materials shine with a value, so that Cycles bakes it exactly, without lighting.

    `source_of(material)` gives a socket to read, or a plain colour.
    """
    undo = []
    try:
        for material in materials:
            tree = material.node_tree
            surface = tree.get_output_node("CYCLES").inputs["Surface"]
            before = surface.links[0].from_socket
            light = tree.nodes.new("ShaderNodeEmission")
            undo.append((tree, light, before, surface))
            source = source_of(material)
            if isinstance(source, bpy.types.NodeSocket) and source.links:
                tree.links.new(source.links[0].from_socket, light.inputs["Color"])
            else:
                color = _constant(source) if isinstance(source, bpy.types.NodeSocket) else source
                light.inputs["Color"].default_value = [*color, 1]
            tree.links.new(light.outputs[0], surface)
        yield
    finally:
        for tree, light, before, surface in undo:
            tree.links.new(before, surface)
            tree.nodes.remove(light)


def _select_only(objects) -> None:
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj in objects)


class _Canvas:
    """Something to bake on. `shown` is the material number at each of its points, counted from 1, or 0."""

    options: dict

    def __init__(self, source, target, reach):
        self.source, self.target, self.reach = source, target, reach

    def bake(self, kind: str, samples: int, from_source=True) -> np.ndarray:
        """The value at every point, as rows of three."""
        bpy.context.scene.cycles.samples = samples
        _select_only([self.source, self.target] if from_source else [self.target])
        self.source.hide_render = not from_source
        self.target.hide_render = False
        bpy.context.view_layer.objects.active = self.target
        rays = {"use_selected_to_active": True, "cage_extrusion": self.reach, "max_ray_distance": self.reach * 2.5} if from_source else {}
        bpy.ops.object.bake(type=kind, use_clear=True, **self.options, **rays)
        return self.read()


class _Texels(_Canvas):
    """The texture atlas of the game mesh."""

    def __init__(self, source, target, reach, size: int):
        super().__init__(source, target, reach)
        self.size = size
        self.options = {"margin": MARGIN, "margin_type": "EXTEND"}
        self._unwrap()
        self.image = bpy.data.images.new("bake", size, size, float_buffer=True, is_data=True)
        materials = [slot.material for slot in target.material_slots]
        for material in materials:
            node = material.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = self.image
            material.node_tree.nodes.active = node
        with _showing(materials, lambda m: [materials.index(m) + 1] * 3):
            self.shown = np.rint(self.bake("EMIT", 1, from_source=False)[:, 0]).astype(int)

    def _unwrap(self) -> None:
        remove_uvs(self.target)
        self.target.data.uv_layers.new(name="atlas")
        _select_only([self.target])
        bpy.context.view_layer.objects.active = self.target
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0.3)
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.average_islands_scale()
        bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=MARGIN / self.size)
        bpy.ops.object.mode_set(mode="OBJECT")

    def read(self) -> np.ndarray:
        pixels = np.empty(self.size * self.size * 4, np.float32)
        self.image.pixels.foreach_get(pixels)
        return pixels.reshape(-1, 4)[:, :3].copy()

    def save(self, values: np.ndarray, path: str) -> None:
        image = bpy.data.images.new(os.path.basename(path), self.size, self.size)
        # Values are stored as they are, so no colour conversion may happen on the way.
        image.colorspace_settings.name = "Non-Color"
        image.pixels.foreach_set(np.column_stack([np.clip(values, 0, 1), np.ones(len(values))]).astype(np.float32).ravel())
        image.file_format = "WEBP"
        image.save(filepath=path, quality=WEBP_QUALITY)
        bpy.data.images.remove(image)


class _Corners(_Canvas):
    """The corners of every triangle, measured a little inside it, where no other surface touches."""

    def __init__(self, source, target, reach):
        mesh = target.data
        points = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", points)
        self.corner_vertex = np.empty(len(mesh.loops), np.int64)
        mesh.loops.foreach_get("vertex_index", self.corner_vertex)
        triangles = points.reshape(-1, 3)[self.corner_vertex].reshape(-1, 3, 3)
        inset = triangles + (triangles.mean(axis=1, keepdims=True) - triangles) * INSET
        materials = np.empty(len(mesh.polygons), np.int32)
        mesh.polygons.foreach_get("material_index", materials)
        cross = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
        self.corner_area = np.repeat(np.linalg.norm(cross, axis=1), 3)

        probe = bpy.data.meshes.new("probe")
        probe.from_pydata(inset.reshape(-1, 3), [], np.arange(len(inset) * 3).reshape(-1, 3))
        for material in mesh.materials:
            probe.materials.append(material)
        probe.polygons.foreach_set("material_index", materials)
        self.layer = probe.color_attributes.new(COLOR_LAYER, "FLOAT_COLOR", "CORNER")
        probe.color_attributes.active_color = self.layer
        holder = bpy.data.objects.new("probe", probe)
        bpy.context.scene.collection.objects.link(holder)
        super().__init__(source, holder, reach)
        self.game_mesh = target
        # It lies on the detailed model, and would throw shade on it.
        target.hide_render = True
        self.options = {"target": "VERTEX_COLORS"}
        self.shown = np.repeat(materials + 1, 3)

    def read(self) -> np.ndarray:
        colors = np.empty(len(self.corner_vertex) * 4, np.float32)
        self.target.data.color_attributes[COLOR_LAYER].data.foreach_get("color", colors)
        return colors.reshape(-1, 4)[:, :3].copy()

    def paint(self, values: np.ndarray) -> None:
        """Colours the game mesh. Corners of one material that meet share their average."""
        _, group = np.unique(np.stack([self.corner_vertex, self.shown]), axis=1, return_inverse=True)
        group = group.ravel()
        weight = self.corner_area + 1e-12
        total = np.bincount(group, weight)
        shared = np.stack([np.bincount(group, weight * values[:, c]) / total for c in range(3)], axis=1)[group]
        remove_uvs(self.game_mesh)
        while self.game_mesh.data.color_attributes:
            self.game_mesh.data.color_attributes.remove(self.game_mesh.data.color_attributes[0])
        layer = self.game_mesh.data.color_attributes.new(COLOR_LAYER, "FLOAT_COLOR", "CORNER")
        self.game_mesh.data.color_attributes.active_color = layer
        layer.data.foreach_set("color", np.column_stack([shared, np.ones(len(shared))]).astype(np.float32).ravel())
        bpy.data.objects.remove(self.target)
        self.game_mesh.hide_render = False


def _srgb(linear: np.ndarray) -> np.ndarray:
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * np.maximum(linear, 0.0031308) ** (1 / 2.4) - 0.055)


def _give_plain_materials(target: bpy.types.Object) -> tuple[list[bpy.types.Material], list[str]]:
    """Replaces the target's materials with empty ones. Returns the detailed ones, and the new names."""
    detailed = [slot.material for slot in target.material_slots]
    for slot, material in zip(target.material_slots, detailed):
        plain = bpy.data.materials.new(plain_name(material.name))
        plain.use_backface_culling = material.use_backface_culling
        slot.material = plain
    return detailed, [slot.material.name for slot in target.material_slots]


def bake(source: bpy.types.Object, target: bpy.types.Object, texture_size: int | None, stray: float, folder: str) -> Bake:
    """Bakes `source` onto `target`: as textures of `texture_size`, or as vertex colours without one.

    `stray` is how far, in metres, the target is from the source it was made from.
    """
    detailed, names = _give_plain_materials(target)
    shaders = {material: principled(material) for material in detailed}
    whole = diameter(target)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.world = bpy.data.worlds.new("bake")
    scene.world.light_settings.distance = whole * 0.25

    reach = max(stray * 1.5, whole * 0.002)
    canvas = _Texels(source, target, reach, texture_size) if texture_size else _Corners(source, target, reach)
    shown = canvas.shown
    with _showing(detailed, lambda m: [detailed.index(m) + 1] * 3):
        found = np.rint(canvas.bake("EMIT", 1)[:, 0]).astype(int)
    hit = found > 0
    covered = shown > 0
    missed = (covered & ~hit).sum() / max(1, covered.sum())

    def look(socket: str) -> np.ndarray:
        if any(shaders[m].inputs[socket].links for m in detailed):
            with _showing(detailed, lambda m: shaders[m].inputs[socket]):
                return np.maximum(canvas.bake("EMIT", LOOK_SAMPLES), 0)
        return np.array([[0, 0, 0], *(_constant(shaders[m].inputs[socket]) for m in detailed)], np.float32)[found]

    def split(values: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """A factor for each material, and what is left to vary at each point."""
        factors = np.zeros((len(detailed) + 1, 3), np.float32)
        for index in range(1, len(detailed) + 1):
            own = (shown == index) & (found == index)
            if not own.any():
                own = (shown == index) & hit
            if own.any():
                factors[index] = np.percentile(values[own], BRIGHTEST, axis=0)
        factor = factors[shown]
        rest = np.where(factor > 1e-4, values / np.maximum(factor, 1e-4), 1)
        return factors, np.where(hit[:, None], np.clip(rest, 0, 1), 1)

    def varies(rest: np.ndarray) -> bool:
        return bool(np.percentile(1 - rest[covered], 95) > FAINTEST_DETAIL)

    print("Baking colour, light, metal and roughness")
    color, color_rest = split(look("Base Color"))
    rough, rough_rest = split(look("Roughness"))
    metal, metal_rest = split(look("Metallic"))
    emission, emission_rest = split(look("Emission Color") * look("Emission Strength"))
    print("Baking the shade in corners")
    occlusion = np.where(hit, canvas.bake("AO", OCCLUSION_SAMPLES)[:, 0], 1)[:, None]

    result = Bake()
    for index, name in enumerate(names, 1):
        result.materials[name] = BakedMaterial(
            base_color=[float(min(1, v)) for v in color[index]],
            metallic=float(min(1, metal[index][0])),
            roughness=float(min(1, rough[index][0])),
            emission=[float(v) for v in emission[index]],
        )
    if missed > 0.02:
        result.lost.append(f"the look of {missed:.0%} of the surface, which strays too far from the detailed model")
    clear = [n for m, n in zip(detailed, names) if shaders[m].inputs["Alpha"].links or shaders[m].inputs["Alpha"].default_value < 1]
    if clear:
        result.lost.append(f"see-through {', '.join(map(plain_name, clear))}, now solid")

    if isinstance(canvas, _Corners):
        # The game's shared looks add their own shade.
        shaded = np.array([False, *(plain_name(name) not in shared_looks() for name in names)])[shown]
        canvas.paint(color_rest * (1 - SHADE_IN_COLORS * (1 - occlusion) * shaded[:, None]))
        for rest, what in ((rough_rest, "patterns in roughness"), (metal_rest, "patterns in metal"), (emission_rest, "patterns in glow")):
            if varies(rest):
                result.lost.append(what)
        if any(shaders[m].inputs["Normal"].links for m in detailed):
            result.lost.append("bumps from normals")
        return result

    print("Baking bumps")
    normal = np.where(hit[:, None], canvas.bake("NORMAL", LOOK_SAMPLES), [0.5, 0.5, 1.0])
    maps = {}
    if varies(color_rest):
        maps["color"] = _srgb(color_rest)
    if varies(emission_rest):
        maps["emission"] = _srgb(emission_rest)
    if varies(occlusion) or varies(rough_rest) or varies(metal_rest):
        maps["orm"] = np.column_stack([occlusion[:, 0], rough_rest[:, 0], metal_rest[:, 0]])
    if np.percentile(np.abs(normal[covered][:, :2] - 0.5), 95) > FAINTEST_DETAIL / 2:
        maps["normal"] = normal
    for kind, values in maps.items():
        result.textures[kind] = os.path.join(folder, f"{kind}.webp")
        canvas.save(values, result.textures[kind])
    return result
