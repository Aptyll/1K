"""Lets the export work in the artist's open scene, and puts everything back afterwards."""

from contextlib import contextmanager

import bpy

KINDS = ("objects", "meshes", "materials", "node_groups", "images", "worlds")


def _everything() -> set:
    return {item for kind in KINDS for item in getattr(bpy.data, kind)}


@contextmanager
def borrowed_scene():
    """Inside, new things may be made and scene settings changed freely. Materials must be copied first."""
    scene = bpy.context.scene
    layer = bpy.context.view_layer
    layer.update()
    before = _everything()
    hidden = {obj: obj.hide_render for obj in scene.objects}
    selected = [obj for obj in layer.objects if obj.select_get()]
    active = layer.objects.active
    bending = [m for obj in scene.objects for m in obj.modifiers if m.type == "ARMATURE" and m.show_viewport]
    poses = {obj.data: obj.data.pose_position for obj in scene.objects if obj.type == "ARMATURE"}
    settings = [(scene.render, "engine"), (scene, "world")]
    settings += [(scene.cycles, name) for name in ("samples", "use_denoising", "device")]
    values = [getattr(owner, name) for owner, name in settings]
    try:
        yield
    finally:
        bpy.data.batch_remove(_everything() - before)
        layer.update()
        for (owner, name), value in zip(settings, values):
            setattr(owner, name, value)
        for obj, value in hidden.items():
            obj.hide_render = value
        for modifier in bending:
            modifier.show_viewport = True
        for armature, value in poses.items():
            armature.pose_position = value
        for obj in layer.objects:
            obj.select_set(obj in selected)
        layer.objects.active = active
