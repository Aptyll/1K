"""Tests the export on small models made here, the good and the broken.

    python tools/art/test_export.py

Not part of `npm run check`, because the pull request check has no Blender. Run it after any change
to the exporter.
"""

import json
import os
import struct
import sys
import tempfile
import unittest

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_glb import export  # noqa: E402
from pipeline import ArtError  # noqa: E402


def read_json(path):
    with open(path, "rb") as file:
        data = file.read()
    return json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])


def material(name="paint", color=(0.5, 0.1, 0.05), checker=False):
    mat = bpy.data.materials.new(name)
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    if checker:
        pattern = mat.node_tree.nodes.new("ShaderNodeTexChecker")
        pattern.inputs["Color1"].default_value, pattern.inputs["Color2"].default_value = (*color, 1), (0, 0, 0, 1)
        mat.node_tree.links.new(pattern.outputs["Color"], shader.inputs["Base Color"])
    return mat


def ball(name="ball", at=(0, 0, 0.75), radius=0.75, mat=None, segments=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=at, segments=segments, ring_count=segments // 2)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat or material())
    return obj


def rig_with(*bones, clip=None):
    data = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for index, name in enumerate(bones):
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = (0, 0, index), (0, 0, index + 1)
    bpy.ops.object.mode_set(mode="OBJECT")
    if clip:
        rig.animation_data_create().action = bpy.data.actions.new(clip)
        for frame, turn in ((0, 0), (10, 0.5), (20, 0)):
            rig.pose.bones[0].rotation_mode = "XYZ"
            rig.pose.bones[0].rotation_euler = (turn, 0, 0)
            rig.pose.bones[0].keyframe_insert("rotation_euler", frame=frame)
    return rig


def hang(obj, rig, bone):
    place = obj.matrix_world.copy()
    obj.parent, obj.parent_type, obj.parent_bone = rig, "BONE", bone
    bpy.context.view_layer.update()
    obj.matrix_world = place


class ExportTest(unittest.TestCase):
    def setUp(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = os.path.join(folder.name, "test-model.glb")

    def export(self, **options):
        export(self.path, **{"kind": "unit", **options})
        return read_json(self.path)

    def assert_refused(self, message, **options):
        with self.assertRaisesRegex(ArtError, message):
            self.export(**options)
        self.assertFalse(os.path.exists(self.path))

    def test_plain_materials_stay_as_they_are(self):
        ball(mat=material("paint.001", (0.5, 0.1, 0.05)))
        gltf = self.export()
        self.assertEqual([m["name"] for m in gltf["materials"]], ["paint"])
        self.assertAlmostEqual(gltf["materials"][0]["pbrMetallicRoughness"]["baseColorFactor"][0], 0.5, 3)
        self.assertNotIn("COLOR_0", gltf["meshes"][0]["primitives"][0]["attributes"])

    def test_node_materials_become_vertex_colours_with_their_own_factor(self):
        ball(mat=material("checked", (0.5, 0.1, 0.05), checker=True))
        gltf = self.export()
        self.assertIn("COLOR_0", gltf["meshes"][0]["primitives"][0]["attributes"])
        color = gltf["materials"][0]["pbrMetallicRoughness"]["baseColorFactor"]
        for value, expected in zip(color, (0.5, 0.1, 0.05)):
            self.assertAlmostEqual(value, expected, 2)

    def test_node_materials_become_shared_textures(self):
        ball("a", mat=material("checked", checker=True))
        ball("b", at=(0, 0, 1.6), radius=0.2, mat=material("other", (0.1, 0.4, 0.1), checker=True))
        gltf = self.export(look="textures", texture_size=128)
        slots = [m["pbrMetallicRoughness"]["baseColorTexture"]["index"] for m in gltf["materials"]]
        self.assertEqual(slots, [slots[0]] * 2)
        self.assertTrue(all(image["mimeType"] == "image/webp" for image in gltf["images"]))

    def test_refuses_nodes_when_told_to_keep_materials(self):
        ball(mat=material(checker=True))
        self.assert_refused("nodes that the game cannot read", look="materials")

    def test_detailed_models_are_simplified_to_the_limit_for_their_height(self):
        ball(segments=128)
        gltf = self.export()
        full = next(node for node in gltf["nodes"] if "MSFT_lod" in node.get("extensions", {}))
        count = lambda node: sum(gltf["accessors"][p["indices"]]["count"] // 3 for p in gltf["meshes"][node["mesh"]]["primitives"])
        levels = [count(full), *(count(gltf["nodes"][i]) for i in full["extensions"]["MSFT_lod"]["ids"])]
        self.assertLessEqual(levels[0], 3000)
        self.assertGreater(levels[0], 2800)
        self.assertEqual(levels, sorted(levels, reverse=True))
        self.assertEqual(len(full["extras"]["MSFT_screencoverage"]), len(levels))
        self.assertEqual(gltf["scenes"][0]["nodes"], [gltf["nodes"].index(full)])

    def test_a_heart_marker_is_kept_in_the_games_axes(self):
        ball()
        marker = bpy.data.objects.new("heart-marker", None)
        marker.location, marker.scale = (1, 2, 3), (0.5, 0.5, 0.5)
        bpy.context.scene.collection.objects.link(marker)
        gltf = self.export()
        index = next(i for i, node in enumerate(gltf["nodes"]) if node["name"] == "heart-marker")
        self.assertIn(index, gltf["scenes"][0]["nodes"])
        self.assertEqual(gltf["nodes"][index]["translation"], [1, 3, -2])
        self.assertEqual(gltf["nodes"][index]["scale"], [0.5] * 3)

    def test_a_hidden_heart_marker_is_left_out(self):
        ball()
        marker = bpy.data.objects.new("heart-marker", None)
        marker.hide_render = True
        bpy.context.scene.collection.objects.link(marker)
        self.assertNotIn("heart-marker", [node["name"] for node in self.export()["nodes"]])

    def test_refuses_a_stretched_heart_marker(self):
        ball()
        marker = bpy.data.objects.new("heart-marker", None)
        marker.scale = (1, 1, 2)
        bpy.context.scene.collection.objects.link(marker)
        self.assert_refused("same on all axes")

    def test_mirrored_and_scaled_parts_still_face_outwards(self):
        obj = ball()
        obj.scale = (-1, 1, 1)
        self.export()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=self.path)
        mesh = next(o for o in bpy.context.scene.objects if o.type == "MESH" and "lod" not in o.name)
        middle = sum((v.co for v in mesh.data.vertices), start=mesh.data.vertices[0].co * 0) / len(mesh.data.vertices)
        self.assertTrue(all((p.center - middle).dot(p.normal) > 0 for p in mesh.data.polygons))

    def test_parts_on_bones_become_one_skinned_mesh(self):
        rig = rig_with("low", "high", clip="idle")
        hang(ball("a", at=(0, 0, 0.5), radius=0.5), rig, "low")
        hang(ball("b", at=(0, 0, 1.2), radius=0.3), rig, "high")
        gltf = self.export()
        self.assertEqual(len(gltf["skins"]), 1)
        self.assertEqual([a["name"] for a in gltf["animations"]], ["idle"])
        heights = [gltf["accessors"][p["attributes"]["POSITION"]]["max"][1] for p in gltf["meshes"][0]["primitives"]]
        self.assertAlmostEqual(max(heights), 1.5, 2)

    def test_refuses_parts_that_follow_no_bone(self):
        rig = rig_with("low", clip="idle")
        hang(ball("a"), rig, "low")
        ball("loose", at=(0, 0, 1.6), radius=0.1)
        self.assert_refused('"loose" has .* follow no bone')

    def test_refuses_a_moved_skeleton(self):
        rig = rig_with("low", clip="idle")
        hang(ball("a"), rig, "low")
        rig.scale = (2, 2, 2)
        bpy.context.view_layer.update()
        self.assert_refused("Apply > All Transforms")

    def test_refuses_an_unknown_clip_name(self):
        rig = rig_with("low", clip="Walk")
        hang(ball("a"), rig, "low")
        self.assert_refused("was not written")

    def test_a_skeleton_without_clips_exports_the_pose(self):
        rig = rig_with("low")
        hang(ball("a", at=(0, 0, 0.75)), rig, "low")
        rig.pose.bones["low"].scale = (1, 0.8, 1)
        gltf = self.export()
        self.assertNotIn("skins", gltf)
        top = max(gltf["accessors"][p["attributes"]["POSITION"]]["max"][1] for p in gltf["meshes"][0]["primitives"])
        self.assertAlmostEqual(top, 1.2, 2)

    def test_refuses_wrong_scale_and_keeps_the_earlier_file(self):
        ball()
        self.export()
        with open(self.path, "rb") as file:
            before = file.read()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ball(at=(0, 0, 75), radius=75)
        with self.assertRaises(ArtError):
            self.export()
        with open(self.path, "rb") as file:
            self.assertEqual(file.read(), before)

    def test_hidden_parts_are_left_out(self):
        ball()
        ball("spare", at=(0, 0, 4)).hide_render = True
        gltf = self.export()
        top = max(gltf["accessors"][p["attributes"]["POSITION"]]["max"][1] for p in gltf["meshes"][0]["primitives"])
        self.assertAlmostEqual(top, 1.5, 2)

    def test_instances_are_exported(self):
        source = ball("leaf", at=(0, 0, 0.4), radius=0.4)
        group = bpy.data.collections.new("group")
        group.objects.link(source)
        bpy.context.scene.collection.objects.unlink(source)
        holder = bpy.data.objects.new("holder", None)
        holder.instance_type, holder.instance_collection = "COLLECTION", group
        bpy.context.scene.collection.objects.link(holder)
        self.assertTrue(self.export(collection=None)["meshes"])

    def test_colour_attribute_nodes_are_kept(self):
        obj = ball("painted", mat=material("painted"))
        ball("plain", at=(0, 0, 1.6), radius=0.2, mat=material("plain", (0.2, 0.3, 0.4)))
        layer = obj.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", [0.25, 0.5, 0.75, 1] * len(obj.data.vertices))
        tree = obj.data.materials[0].node_tree
        node = tree.nodes.new("ShaderNodeVertexColor")
        node.layer_name = "Color"
        tree.links.new(node.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
        gltf = self.export()
        has_colors = {gltf["materials"][p["material"]]["name"]: "COLOR_0" in p["attributes"] for p in gltf["meshes"][0]["primitives"]}
        self.assertEqual(has_colors, {"painted": True, "plain": False})

    def test_the_open_scene_is_left_as_it_was(self):
        obj = ball("test-model", mat=material(checker=True))
        ball("spare").hide_render = True
        names = lambda: [sorted(item.name for item in kind) for kind in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images)]
        before = names()
        first = self.export()
        self.assertEqual(names(), before)
        self.assertFalse(obj.hide_render)
        self.assertEqual(self.export(), first)

    def test_refuses_missing_materials_and_empty_scenes(self):
        self.assert_refused("nothing visible")
        ball().data.materials.clear()
        self.assert_refused("without a material")

    def test_refuses_an_unknown_collection_and_a_missing_kind(self):
        ball()
        self.assert_refused("no collection called", collection="nope")
        self.assert_refused("Add --kind", kind=None)


if __name__ == "__main__":
    unittest.main()
