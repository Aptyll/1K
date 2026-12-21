"""Writes an animated robot: a .blend for artists and a .glb for the game.

python export.py --model piece.blend --out folder [--robot glint]

Each clip becomes one Blender action. The scene is left on the first frame of
the attack, which is the combat-ready pose.
"""
import argparse
import json
import os

import bpy
from mathutils import Quaternion

import glint
import keystone
import keystone_rig

FPS = 60
ACTION = {"march": "move"}  # the game's clip names
ROBOTS = {"keystone": keystone, "glint": glint}


def action(robot, clip):
    k = robot.motion
    length, loops, _ = k.CLIPS[clip]
    rig = robot.rig
    rig.animation_data_create()
    act = bpy.data.actions.new(ACTION.get(clip, clip))
    act.use_fake_user = True
    rig.animation_data.action = act
    last = {}
    for f in range(round(length * FPS) + 1):
        robot.pose(k.sample(clip, f / FPS))  # the last frame of a loop equals the first
        for pb in rig.pose.bones:
            q = pb.rotation_quaternion
            if pb.name in last and q.dot(last[pb.name]) < 0:
                pb.rotation_quaternion = -q  # keep turning the short way round
            last[pb.name] = Quaternion(pb.rotation_quaternion)
            pb.keyframe_insert("rotation_quaternion", frame=f)
            pb.keyframe_insert("location", frame=f)
    rig.animation_data.action = None
    return act


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--robot", choices=ROBOTS, default="keystone")
    a = ap.parse_args()
    k = ROBOTS[a.robot]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    robot = keystone_rig.Robot(a.model, motion=k)
    for pb in robot.rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    acts = [action(robot, c) for c in k.CLIPS]
    robot.pose(k.sample("attack", 0.0))
    robot.rig.matrix_world.identity()  # models face -Y
    sc.frame_set(0)
    os.makedirs(a.out, exist_ok=True)
    glb = os.path.join(a.out, a.robot + ".glb")
    for act in acts:  # one track per clip, which is how glTF wants them
        t = robot.rig.animation_data.nla_tracks.new()
        t.name = act.name
        t.strips.new(act.name, 0, act)
        t.mute = True
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True, export_apply=False,
                              export_animation_mode="ACTIONS", export_force_sampling=True, export_optimize_animation_size=True)
    blend = os.path.join(a.out, "piece.blend")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend), compress=True)
    info = {"march_speed": k.SPEED, "fps": FPS,
            "clips": {ACTION.get(c, c): {"length": v[0], "loops": v[1], "events": v[2]} for c, v in k.CLIPS.items()}}
    with open(os.path.join(a.out, "motion.json"), "w") as f:
        json.dump(info, f, indent=2)
    print({p: os.path.getsize(os.path.join(a.out, p)) for p in os.listdir(a.out)})


if __name__ == "__main__":
    main()
