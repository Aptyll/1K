"""Measures the runner's joints and outline into glint_shape.json. Run it again if the model's shape changes.

python glint_shape.py robot-runner-rig.blend
"""
import json
import os
import sys

import bpy
import numpy as np

C = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.0]])  # Blender models face -Y; the motion faces +X


def main():
    bpy.ops.wm.open_mainfile(filepath=sys.argv[1])
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mesh = next(o for o in bpy.data.objects if o.type == "MESH" and o.vertex_groups)
    turn = lambda v: C.T @ np.array(v)
    points = {g.index: [] for g in mesh.vertex_groups}
    for v in mesh.data.vertices:
        points[max(v.groups, key=lambda g: g.weight).group].append(turn(v.co))
    # The outermost points in many directions are enough to tell what touches the ground.
    a = np.arange(60) * 2.39996
    z = 1 - 2 * (np.arange(60) + 0.5) / 60
    ways = np.column_stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z])
    outline = {}
    for g in mesh.vertex_groups:
        V = np.array(points[g.index])
        if len(V):
            outline[g.name] = V[sorted(set((V @ ways.T).argmax(0)))].round(3).tolist()
    bones = rig.data.bones
    shape = {
        "joints": {b.name: turn(b.head_local).round(4).tolist() for b in bones},
        "toes": {s: turn(bones["foot." + s].tail_local).round(4).tolist() for s in "LR"},
        "grips": {s: turn(bones["fore." + s].tail_local).round(4).tolist() for s in "LR"},
        "outline": outline,
    }
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "glint_shape.json"), "w") as f:
        json.dump(shape, f, separators=(",", ":"))


main()
