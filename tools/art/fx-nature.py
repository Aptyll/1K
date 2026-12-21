"""Builds every nature effect model: src/modules/vfx/content/fx-nature-*/*.glb

    python3 tools/art/fx-nature.py            # all of them
    python3 tools/art/fx-nature.py petal pod  # some of them

Needs numpy only. Models are Y up, face +Z and use the shared art palette.
The renderer has no transparency, so each one is a closed solid that looks
right from every side and at any size as it shrinks away.
"""

import json
import os
import struct
import sys

import numpy as np

OUT = os.path.join(os.path.dirname(__file__), "../../src/modules/vfx/content")

# name: (sRGB hex, emission). Pink is nature's only glow.
COLORS = {
    "jade": ("#3FA35F", 0),
    "deep": ("#2C7A4B", 0),
    "lime": ("#CBE06A", 0.15),
    "plum": ("#5E3350", 0),
    "pink": ("#FF4FA8", 0.12),
    "hot": ("#FF4FA8", 0.4),
    "blush": ("#FFC9E2", 0.25),
    "dry": ("#A08468", 0),
    "pale": ("#F6D3E1", 0),
}


def linear(hex_color):
    c = np.array([int(hex_color[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Model:
    def __init__(self):
        self.parts = {}

    def surface(self, points, triangles, colors):
        """Adds one smooth closed surface. `colors` names a colour per triangle."""
        points = np.asarray(points, float)
        triangles = np.asarray(triangles)
        a, b, c = (points[triangles[:, i]] for i in range(3))
        face = np.cross(b - a, c - a)
        keep = np.linalg.norm(face, axis=1) > 1e-10
        triangles, face, a = triangles[keep], face[keep], a[keep]
        colors = np.asarray(colors)[keep]
        # Welded by position, so that seams and poles stay smooth.
        _, weld = np.unique(np.round(points, 6), axis=0, return_inverse=True)
        weld = weld.reshape(-1)
        total = np.zeros((weld.max() + 1, 3))
        for i in range(3):
            np.add.at(total, weld[triangles[:, i]], face)
        normals = total[weld]
        normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
        if np.einsum("ij,ij->", a - points.mean(0), face) < 0:
            triangles, normals = triangles[:, ::-1], -normals
        for color in np.unique(colors):
            self.parts.setdefault(str(color), []).append((points, normals, triangles[colors == color]))

    def add(self, other, matrix=np.eye(3), offset=(0, 0, 0)):
        for color, parts in other.parts.items():
            for points, normals, triangles in parts:
                turned = normals @ np.linalg.inv(matrix)
                turned /= np.maximum(np.linalg.norm(turned, axis=1, keepdims=True), 1e-12)
                self.parts.setdefault(color, []).append((points @ matrix.T + offset, turned, triangles))
        return self

    def save(self, name):
        visual = f"fx-nature-{name}"
        binary, views, accessors, primitives, materials = b"", [], [], [], []

        def accessor(data, component, kind):
            nonlocal binary
            views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": data.nbytes})
            binary += data.tobytes()
            binary += b"\0" * (-len(binary) % 4)
            entry = {"bufferView": len(views) - 1, "componentType": component, "count": len(data), "type": kind}
            if kind == "VEC3":
                entry |= {"min": data.min(0).tolist(), "max": data.max(0).tolist()}
            accessors.append(entry)
            return len(accessors) - 1

        count, low, high = 0, np.full(3, np.inf), np.full(3, -np.inf)
        for color, parts in sorted(self.parts.items()):
            points, normals, indices, start = [], [], [], 0
            for p, n, t in parts:
                used, t = np.unique(t, return_inverse=True)
                points.append(p[used])
                normals.append(n[used])
                indices.append(t.reshape(-1) + start)
                start += len(used)
            points = np.concatenate(points).astype("<f4")
            indices = np.concatenate(indices).astype("<u4")
            count += len(indices) // 3
            low, high = np.minimum(low, points.min(0)), np.maximum(high, points.max(0))
            hex_color, glow = COLORS[color]
            base = linear(hex_color)
            material = {
                "name": color,
                "pbrMetallicRoughness": {"baseColorFactor": [*base.tolist(), 1], "metallicFactor": 0, "roughnessFactor": 0.6},
            }
            if glow:
                material["emissiveFactor"] = base.tolist()
                material["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": glow}}
            materials.append(material)
            primitives.append({
                "attributes": {
                    "POSITION": accessor(points, 5126, "VEC3"),
                    "NORMAL": accessor(np.concatenate(normals).astype("<f4"), 5126, "VEC3"),
                },
                "indices": accessor(indices, 5125, "SCALAR"),
                "material": len(materials) - 1,
            })
        document = {
            "asset": {"version": "2.0", "generator": "tools/art/fx-nature.py"},
            "extensionsUsed": ["KHR_materials_emissive_strength"],
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0, "name": visual}],
            "meshes": [{"primitives": primitives}],
            "materials": materials,
            "accessors": accessors,
            "bufferViews": views,
            "buffers": [{"byteLength": len(binary)}],
        }
        text = json.dumps(document, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        folder = os.path.join(OUT, visual)
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, f"{visual}.glb"), "wb") as file:
            file.write(struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(binary)))
            file.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
            file.write(struct.pack("<II", len(binary), 0x004E4942) + binary)
        with open(os.path.join(folder, "visual.ts"), "w") as file:
            file.write(
                "import type { VisualDef } from '@contracts';\n"
                f"import model from './{visual}.glb?url';\n\n"
                "/** Built by tools/art/fx-nature.py. */\n"
                f"export default {{ id: '{visual}', kind: 'effect', model }} satisfies VisualDef;\n"
            )
        print(f"{visual:24} {count:5} triangles, size {np.round(high - low, 2)}")


def turn(x=0, y=0, z=0):
    """Rotation about X, then Y, then Z, in degrees."""
    (cx, cy, cz), (sx, sy, sz) = np.cos(np.radians([x, y, z])), np.sin(np.radians([x, y, z]))
    return (
        np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
        @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
        @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    )


def loft(rings, color_of):
    """Joins closed rings into a solid. `color_of(ring, side)` runs from 0 to 1 both ways."""
    rings = np.asarray(rings, float)
    count, around, _ = rings.shape
    points = [*rings.reshape(-1, 3), rings[0].mean(0), rings[-1].mean(0)]
    triangles, colors = [], []
    for i in range(count - 1):
        for j in range(around):
            a, b = i * around + j, i * around + (j + 1) % around
            color = color_of((i + 0.5) / (count - 1), (j + 0.5) / around)
            triangles += [(a, b, a + around), (b, b + around, a + around)]
            colors += [color, color]
    start, end = count * around, count * around + 1
    for j in range(around):
        k = (j + 1) % around
        triangles += [(start, k, j), (end, end - 1 - around + j, end - 1 - around + k)]
        colors += [color_of(0, (j + 0.5) / around), color_of(1, (j + 0.5) / around)]
    model = Model()
    model.surface(points, triangles, colors)
    return model


def tube(path, radius, color_of, around=8):
    """A round stem along a path. `radius` is one number per point."""
    path = np.asarray(path, float)
    tangents = np.gradient(path, axis=0)
    tangents /= np.linalg.norm(tangents, axis=1, keepdims=True)
    side = np.cross(tangents[0], [0.31, 0.17, 0.93])
    rings = []
    for point, tangent, r in zip(path, tangents, radius):
        side = side - tangent * (side @ tangent)
        side /= np.linalg.norm(side)
        other = np.cross(tangent, side)
        angles = np.arange(around) / around * 2 * np.pi
        rings.append(point + r * (np.outer(np.cos(angles), side) + np.outer(np.sin(angles), other)))
    return loft(rings, color_of)


def blade(length, width, color_of, cup=0.3, curl=0.0, thick=0.04, peak=0.45, steps=9, across=6, crease=0.0, tip=1.0):
    """A petal or leaf from the origin along +Y, with its inner face towards +Z.

    `cup` bends the sides forwards, `curl` bends the tip forwards (radians),
    `peak` is where it is widest and a higher `tip` makes a sharper point.
    `color_of(along, inner)` picks the colour.
    """
    u = np.linspace(0, 1, steps)
    power = np.log(0.5) / np.log(peak)
    profile = np.sin(np.pi * u**power) ** np.where(u < peak, 0.8, tip)
    profile = np.maximum(profile, 0.02)
    profile[0] = 0.16
    angle = curl * u
    step = length / (steps - 1)
    y = np.concatenate([[0], np.cumsum(np.cos((angle[1:] + angle[:-1]) / 2) * step)])
    z = np.concatenate([[0], np.cumsum(np.sin((angle[1:] + angle[:-1]) / 2) * step)])
    v = np.linspace(-1, 1, across + 1)
    rings = []
    for i in range(steps):
        half = width / 2 * profile[i]
        forward = cup * half * v**2 + crease * half * np.abs(v)
        swell = thick * (1 - np.abs(v) ** 3) * min(1, profile[i] * 1.6) + 0.004
        up = np.array([0, np.cos(angle[i]), np.sin(angle[i])])
        out = np.array([0, -np.sin(angle[i]), np.cos(angle[i])])
        middle = np.array([0, y[i], z[i]])
        line = [middle + np.array([half * a, 0, 0]) + out * f for a, f in zip(v, forward)]
        front = [p + out * s / 2 for p, s in zip(line, swell)]
        back = [p - out * s / 2 for p, s in zip(line, swell)]
        rings.append(front + back[::-1])
    return loft(rings, lambda along, side: color_of(along, side < 0.5))


def centered(model):
    points = np.concatenate([p for parts in model.parts.values() for p, _, _ in parts])
    return Model().add(model, offset=-(points.min(0) + points.max(0)) / 2)


def petal():
    return centered(blade(0.46, 0.34, lambda u, inner: "blush" if u < 0.3 else "pink", cup=0.55, curl=0.7, peak=0.6, thick=0.05, tip=0.7))


def leaf():
    return centered(blade(0.5, 0.26, lambda u, inner: "lime" if u > 0.66 else "jade", cup=0.1, curl=0.8, crease=0.45, thick=0.045, peak=0.4, tip=1.3))


def husk():
    """A leaf that has wilted. Dying must not look like healing."""
    return centered(blade(0.5, 0.24, lambda u, inner: "dry" if u > 0.5 else "plum", cup=0.5, curl=1.5, crease=0.5, thick=0.045, peak=0.4, tip=1.3))


def thorn():
    """Stands on the ground and hooks towards +Z."""
    u = np.linspace(0, 1, 11)
    path = np.stack([0 * u, 1.0 * np.sin(u * 1.25) / np.sin(1.25), 0.42 * u**2.2], 1)
    radius = 0.15 * (1 - u) ** 0.75 + 0.004
    return tube(path, radius, lambda along, _: "plum" if along < 0.42 else "pink" if along < 0.75 else "blush", 7)


def pod():
    """The seed a shooter lobs. Its glowing nose points along +Z."""
    u = np.linspace(0, 1, 13)
    radius = 0.23 * np.sin(np.pi * u**0.8) ** 0.7 + 0.004
    model = tube(np.stack([0 * u, 0 * u, 0.7 * u - 0.35], 1), radius, lambda along, _: "hot" if along > 0.62 else "plum", 12)
    sepal = blade(0.62, 0.3, lambda u, inner: "lime" if u > 0.72 else "jade", cup=0.9, curl=-0.5, thick=0.05, peak=0.45)
    for i in range(4):
        # Base at the tail, lying along the body, with the tip flared off it.
        model.add(sepal, turn(z=i * 90 + 45) @ turn(x=76), turn(z=i * 90 + 45) @ np.array([0, 0.05, -0.38]))
    return model


def slash():
    """A thorned briar whip, flat on XZ. Radius 1, its middle on +Z, moving towards +X."""
    count = 25
    u = np.linspace(0, 1, count)
    angles = np.radians(-75 + 150 * u)
    # Fat near the leading end, drawn out to nothing behind it.
    body = np.sin(np.pi * u**1.9) ** 0.85
    rings = []
    for a, b in zip(angles, body):
        out = np.array([np.sin(a), 0, np.cos(a)])
        wide, tall = 0.06 * b + 0.004, 0.045 * b + 0.003
        rings.append([out * (1 - 0.08 * b + wide * np.cos(t)) + np.array([0, tall * np.sin(t), 0]) for t in np.arange(10) / 10 * 2 * np.pi])
    model = loft(rings, lambda along, side: "blush" if side < 0.15 or side > 0.85 else "hot")
    spike = blade(0.2, 0.1, lambda u, inner: "hot", cup=0, thick=0.07, peak=0.25, steps=6, across=4, tip=1.4)
    for i in (9, 12, 15, 18, 20):
        a, b = np.degrees(angles[i]), body[i]
        out = np.array([np.sin(angles[i]), 0, np.cos(angles[i])])
        model.add(spike, turn(y=a - 38) @ turn(x=90) * (0.55 + 0.5 * b), out * (1 - 0.05 * b))
    return model


def flash():
    """The moment of a hit: a sharp seven-pointed flower facing +Y."""
    model = Model()
    ray = blade(1, 0.36, lambda u, inner: "blush" if u < 0.55 else "hot", cup=0.2, curl=0.35, thick=0.09, peak=0.3, tip=1.5)
    for i in range(7):
        size = (1, 0.72, 0.9, 0.66, 1, 0.74, 0.85)[i]
        model.add(ray, turn(y=i * 360 / 7) @ turn(x=72) * size, (0, 0, 0))
    u = np.linspace(0, 1, 9)
    model.add(tube(np.stack([0 * u, 0.3 * u - 0.1, 0 * u], 1), 0.2 * np.sin(np.pi * u) ** 0.6 + 0.003, lambda *_: "blush", 10))
    return model


def ring():
    """Two briars twisted into a ring of radius 1. Marks where a pod will land."""
    model = Model()
    t = np.linspace(0, 2 * np.pi, 73)
    for phase, color in ((0, "hot"), (np.pi, "plum")):
        wave = 9 * t + phase
        radius = 1 + 0.05 * np.cos(wave)
        path = np.stack([radius * np.sin(t), 0.05 + 0.045 * np.sin(wave), radius * np.cos(t)], 1)
        model.add(tube(path, np.full(73, 0.026), lambda *_, c=color: c, 6))
    barb = blade(0.16, 0.1, lambda u, inner: "blush", cup=0, thick=0.05, peak=0.25, steps=5, across=4, tip=1.4)
    for i in range(9):
        a = i * 40 + 12
        model.add(barb, turn(y=a) @ turn(x=70), turn(y=a) @ np.array([0, 0.05, 1.02]))
    return model


def sprout():
    """The healing mark: a seedling that stands on the ground."""
    u = np.linspace(0, 1, 8)
    model = tube(np.stack([0.03 * np.sin(u * 3), 0.42 * u, 0 * u], 1), 0.04 - 0.012 * u, lambda *_: "jade", 7)
    leaves = blade(0.42, 0.27, lambda u, inner: "lime", cup=0.35, curl=-0.7, crease=0.25, thick=0.05, peak=0.5, tip=1)
    model.add(leaves, turn(y=90) @ turn(x=48), (0.0, 0.4, 0))
    model.add(leaves, turn(y=-90) @ turn(x=56) * 0.88, (0.0, 0.4, 0))
    return model


def sepal():
    """One wall of a spawn bud. Hinged at its base, jade outside and pale green inside (+Z)."""
    return blade(
        1.25, 0.95,
        lambda u, inner: ("jade" if u < 0.22 else "lime") if inner else ("deep" if u < 0.25 else "lime" if u > 0.86 else "jade"),
        cup=0.6, curl=0.75, thick=0.08, peak=0.42, steps=13, across=8, tip=1.05,
    )


def bloom():
    """An open flower on a stem: what a fallen creature leaves, and the end of a heal."""
    u = np.linspace(0, 1, 7)
    model = tube(np.stack([0.05 * u**2, 0.34 * u, 0 * u], 1), 0.036 - 0.008 * u, lambda *_: "jade", 7)
    piece = blade(0.27, 0.22, lambda *_: "pale", cup=0.4, curl=-0.35, thick=0.045, peak=0.62, steps=7, across=4, tip=0.7)
    for i in range(5):
        model.add(piece, turn(y=i * 72) @ turn(x=56), (0.05, 0.34, 0))
    h = np.linspace(0, 1, 7)
    model.add(tube(np.stack([0.05 + 0 * h, 0.33 + 0.12 * h, 0 * h], 1), 0.075 * np.sin(np.pi * h) ** 0.6 + 0.002, lambda *_: "lime", 8))
    leaf_part = blade(0.26, 0.15, lambda u, inner: "jade", cup=0.2, curl=-0.6, crease=0.3, thick=0.035, peak=0.45, steps=6, across=4)
    model.add(leaf_part, turn(y=70) @ turn(x=55), (0, 0.05, 0))
    model.add(leaf_part, turn(y=-120) @ turn(x=62), (0, 0.04, 0))
    return model


def fiddlehead():
    """A fern shoot, still curled. Rises around a spawn. The curl leans to +Z."""
    stem = np.linspace(0, 1, 12)
    straight = np.stack([0 * stem, 0.75 * stem, -0.1 * np.sin(stem * np.pi)], 1)
    t = np.linspace(0, 1, 26)[1:]
    angle, r = t * 2 * np.pi * 1.45, 0.23 * (1 - 0.8 * t)
    center = np.array([0, 0.75, 0.23])
    curl = center + np.stack([0.02 * t, r * np.sin(angle), -r * np.cos(angle)], 1)
    path = np.concatenate([straight, curl])
    v = np.linspace(0, 1, len(path))
    model = tube(path, 0.085 * (1 - 0.6 * v), lambda along, _: "deep" if along < 0.25 else "jade" if along < 0.72 else "lime", 8)
    leaflet = blade(0.24, 0.13, lambda u, inner: "lime" if u > 0.6 else "jade", cup=0.2, curl=0.5, thick=0.03, peak=0.4, steps=5, across=4)
    for i, height in enumerate((0.3, 0.45, 0.6)):
        for sign in (-1, 1):
            model.add(leaflet, turn(z=-sign * 62) * (1 - i * 0.15), (0, height, -0.08))
    return model


def pair():
    """Two leaves in a V, floating. Rises through a heal. Turned to show its V along Z."""
    model = Model()
    half = blade(0.42, 0.24, lambda u, inner: "lime", cup=0.2, curl=-0.35, crease=0.2, thick=0.07, peak=0.5, tip=1)
    model.add(half, turn(y=90) @ turn(x=44))
    model.add(half, turn(y=-90) @ turn(x=44))
    return centered(model)


MODELS = [petal, leaf, husk, thorn, pod, slash, flash, ring, sprout, sepal, bloom, fiddlehead, pair]

if __name__ == "__main__":
    chosen = sys.argv[1:]
    unknown = set(chosen) - {model.__name__ for model in MODELS}
    if unknown:
        sys.exit(f"No model called {', '.join(sorted(unknown))}")
    for model in MODELS:
        if not chosen or model.__name__ in chosen:
            model().save(model.__name__)
