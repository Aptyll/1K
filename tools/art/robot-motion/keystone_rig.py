"""Loads a robot model and drives its rig with keystone.py, or with the motion of another robot."""
import bpy
import numpy as np
from mathutils import Matrix, Vector

import keystone

# Blender models face -Y; the motion faces +X.
C = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.0]])


class Robot:
    def __init__(self, blend=None, like=None, motion=keystone):
        self.motion = motion
        sc = bpy.context.scene
        if like:
            self.rig = like.rig.copy()
            self.rig.data = like.rig.data
            sc.collection.objects.link(self.rig)
            for src in like.parts:
                o = src.copy()
                o.parent = self.rig
                for mod in o.modifiers:
                    if mod.type == "ARMATURE":
                        mod.object = self.rig
                sc.collection.objects.link(o)
            self.J = like.J
            return
        with bpy.data.libraries.load(blend) as (src, dst):
            dst.collections = [c for c in src.collections if c.startswith("robot-")][:1]
        col = dst.collections[0]
        sc.collection.children.link(col)
        self.rig = next(o for o in col.all_objects if o.type == "ARMATURE")
        meshes = [o for o in col.all_objects if o.type == "MESH"]
        self.J = {b.name: C.T @ np.array(b.head_local) for b in self.rig.data.bones}
        if "gate" in self.J and not any(o.name.startswith("ramrod") for o in meshes):
            meshes += _rods(col, self.rig, meshes)
        self.parts = _join(meshes, self.rig)

    def pose(self, channels, x=0.0, y=0.0):
        W = self.motion.solve(channels, self.J)
        M = {}
        for b in self.rig.data.bones:
            R, P = W[b.name]
            M[b.name] = Matrix.Translation(Vector(C @ P)) @ Matrix((C @ R @ C.T).tolist()).to_4x4() @ b.matrix_local.to_3x3().to_4x4()
        for b in self.rig.data.bones:
            if b.parent:
                rest = b.parent.matrix_local.inverted() @ b.matrix_local
                basis = rest.inverted() @ M[b.parent.name].inverted() @ M[b.name]
            else:
                basis = b.matrix_local.inverted() @ M[b.name]
            self.rig.pose.bones[b.name].matrix_basis = basis
        self.rig.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(np.pi / 2, 4, "Z")


def _rods(col, rig, meshes):
    """Pistons that carry the fist, until the model brings its own."""
    b, a = (np.array(rig.data.bones[n].head_local) for n in ("hand.R", "fore.R"))
    axis = Vector((b - a) / np.linalg.norm(b - a))
    turn = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
    steel = bpy.data.materials.new("ramrod")
    steel.use_nodes = True
    s = steel.node_tree.nodes["Principled BSDF"]
    s.inputs["Base Color"].default_value = (0.60, 0.60, 0.62, 1)
    s.inputs["Metallic"].default_value = 1.0
    s.inputs["Roughness"].default_value = 0.28
    out = []
    # One thick piston with two guides: reads as a single strong shape.
    for r, dx, dy in ((0.105, 0, 0), (0.042, 0.155, 0), (0.042, -0.155, 0)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=0.44)
        o = bpy.context.object
        o.name = "ramrod"
        o.matrix_world = Matrix.Translation(Vector(b) - axis * 0.16) @ turn @ Matrix.Translation((dx, dy, 0))
        bpy.context.view_layer.update()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        o.data.shade_smooth()
        o.data.materials.append(steel)
        o.vertex_groups.new(name="hand.R").add(range(len(o.data.vertices)), 1.0, "REPLACE")
        out.append(o)
    return out


def _join(meshes, rig):
    """Bakes modifiers and merges the model into one mesh, for speed."""
    dg = bpy.context.evaluated_depsgraph_get()
    rig.data.pose_position = "REST"
    dg.update()
    for o in meshes:
        for mod in list(o.modifiers):
            if mod.type == "ARMATURE":
                o.modifiers.remove(mod)
    dg = bpy.context.evaluated_depsgraph_get()
    baked = {o: bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg) for o in meshes}
    bpy.ops.object.select_all(action="DESELECT")
    for o, me in baked.items():
        o.modifiers.clear()
        o.data = me
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    mod = body.modifiers.new("rig", "ARMATURE")
    mod.object = rig
    rig.data.pose_position = "POSE"
    return [body]
