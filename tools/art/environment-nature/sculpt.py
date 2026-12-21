"""Sculpting with distance fields: forms blend into each other like clay, then get painted by height, crease and edge."""

import bpy
import numpy as np
from palette import PALETTE
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


def color(name):
    return np.array(PALETTE[name])


def lerp(a, b, t):
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def join(a, b, blend):
    """The union of two distances, with a soft seam of this width."""
    h = np.clip(0.5 + 0.5 * (b - a) / blend, 0, 1)
    return b * (1 - h) + a * h - blend * h * (1 - h)


def cut(a, b, blend):
    return -join(-a, -b, blend)


class Limb:
    """A tapered limb along a path, with `ridges` that wind around it."""

    def __init__(self, points, radii, ridges=0, amount=0.2, twist=5):
        points = np.asarray(points, float)
        for _ in range(3):  # round the corners of the path
            points = np.concatenate([points[:1], *[[0.75 * a + 0.25 * b, 0.25 * a + 0.75 * b] for a, b in zip(points, points[1:])], points[-1:]])
        along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
        at = np.linspace(0, along[-1], 160)
        self.points = np.c_[[np.interp(at, along, points[:, k]) for k in range(3)]].T
        self.radii = np.interp(np.linspace(0, 1, 160), np.linspace(0, 1, len(radii)), radii)
        self.tree, self.ridges, self.amount, self.twist = cKDTree(self.points), ridges, amount, twist

    def __call__(self, p):
        distance, i = self.tree.query(p)
        radius = self.radii[i]
        if self.ridges:
            away = p - self.points[i]
            angle = np.arctan2(away[:, 1], away[:, 0])
            ridge = np.abs(np.cos(0.5 * (self.ridges * angle + self.twist * i / 160))) ** 0.55 - 0.7
            radius = radius * (1 + self.amount * ridge)
        return distance - radius


def sculpt(shape, low, high, step, paint, name, material):
    """Makes a mesh of `shape`, a function from points to distances. `paint` gets points, normals and shade in creases."""
    low, high = np.asarray(low, float), np.asarray(high, float)
    axes = [np.arange(a, b + step, step) for a, b in zip(low, high)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    field = shape(grid.reshape(-1, 3)).reshape(grid.shape[:3]).astype(np.float32)
    field = gaussian_filter(field, 0.6)
    vertices, faces, _, _ = marching_cubes(field, 0, spacing=(step,) * 3)

    def sample(values, at):
        return map_coordinates(values, at.T, order=1, mode="nearest")

    cells = vertices / step
    normals = unit(np.c_[[sample(np.gradient(field, axis=k), cells) for k in range(3)]].T)
    open_air = np.ones(len(vertices))
    for reach, weight in ((0.12, 0.3), (0.35, 0.35), (0.8, 0.35)):
        open_air -= weight * np.clip(1 - sample(field, cells + normals * reach / step) / reach, 0, 1)
    points = vertices + low
    colors = paint(points, normals) * lerp((0.62, 0.62, 0.70), (1, 1, 1), np.clip(open_air, 0, 1)[:, None])
    return add_mesh(name, points, faces[:, ::-1], material, colors)


def add_mesh(name, points, faces, material, colors=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.asarray(points).tolist(), [], [list(map(int, f)) for f in faces])
    mesh.materials.append(material)
    if colors is not None:
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.c_[np.clip(colors, 0, 1), np.ones(len(colors))].astype(np.float32).ravel())
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    made = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(made)
    return made


def matte(name, base=None, roughness=0.85):
    """A material in one plain colour, or without one, in the colours painted on the mesh."""
    made = bpy.data.materials.get(name)
    if made:
        return made
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = roughness
    if base:
        shader.inputs["Base Color"].default_value = (*PALETTE[base], 1)
    else:
        source = made.node_tree.nodes.new("ShaderNodeVertexColor")
        source.layer_name = "Color"
        made.node_tree.links.new(source.outputs[0], shader.inputs["Base Color"])
    return made
