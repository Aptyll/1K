# Rendering

Owner: thread "Render textures and shadows". Skeletons and clips: thread "Render skeletons and animation clips".

Supplies the `renderer` service, on WebGPU with no engine. It draws copies of a visual together, so a crowd of one unit is cheap.

## What a model can use

Everything in core glTF materials: base colour, metallic and roughness, normal, emission and occlusion maps, vertex
colours, cutouts (alpha mode "mask"), see-through surfaces ("blend") and double-sided surfaces. Emission strength, texture
mapping and WebP images work too. All textures of a material must use the same UV map and mapping.

Materials with the same images, alpha mode and sidedness become one draw call, so let a model's materials share images.
See-through surfaces cost more: each copy is a draw of its own.

`?view=gallery&only=rendering-check` shows every feature at once. The raised F must look raised on both halves of the block.

## One frame

1. `surface.wgsl` draws every model into an HDR picture (`PICTURE_FORMAT`, linear colours, `SAMPLES` samples per pixel). It
   reads the textures and calls `shadeMaterial(MaterialPoint, MaterialLight)` from `standard-look.wgsl`. The light itself is
   in `lighting.wgsl`.
2. `finish.wgsl` applies the exposure and Khronos PBR Neutral, the view transform that the art guide uses in Blender.

A new pass that draws into the picture outputs linear colours, with no tone mapping of its own.

| Bind group | Holds |
| --- | --- |
| 0 | `frame.wgsl`: camera, light, and the position and tint of every copy |
| 1 | The model's materials and textures |
| 2 | `skeleton/skin.wgsl`: the posed joints of every animated copy |

## Checked against Blender

`rendering-check` was rendered in Cycles with the same camera and light, without shadows and bounced light. The script is
`/mnt/project-files/rendering/blender_reference.py`. Paint, matte surfaces, normal maps and tone mapping match closely. Metal
differs, because it reflects a simple sky and ground here instead of the scene around it.

## Skeletons and clips

A `.glb` with a skin or an animation becomes an animated model. All of this is in `skeleton/`.

1. **At load**, `rig.ts` turns every clip into joint matrices at 60 frames per second. Bones that no vertex follows are left
   out. Moving objects without a skin become joints too.
2. **Each frame**, `Poser` runs one compute pass, `pose.wgsl`, before anything is drawn. For each copy it blends two baked
   frames, and also the clip being left (`DrawItem.clipFrom`).
3. **Every pass that draws models** uses `Poser.vertexLayout` as vertex buffer 1 and `poser.bindGroup` as bind group 2, and
   calls `skinMatrix`. Passes share the poses, so another pass adds no posing work.

A model may have 256 bones that move vertices, and 4 bones per vertex. Shape keys are not supported. `idle` and `move`
repeat. The other clips hold their last pose. A clip that the model does not have shows the rest pose.

`?view=gallery&only=<id>&clip=attack` plays a clip, and `&at=0.5` freezes it at that second.

Posed test models match Blender's own result to within 0.5 mm. For 300 copies of a 19-bone robot in a crossfade, posing took
0.1 ms per frame of processor time, and 2 ms on a software graphics card. Drawing them has not been measured on a real one.

Not done yet: shadows, bloom, and simpler models at a distance. Speed has not been
measured on a real graphics card.
