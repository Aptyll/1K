# Rendering

Owner: thread "Render textures and shadows". Skeletons and clips: thread "Render skeletons and animation clips".
Next: measure the frame rate on a real graphics card, then make the slowest part cheaper.

Supplies the `renderer` service, on WebGPU with no engine. It draws copies of a visual together, so a crowd of one unit is cheap.

## What a model can use

Everything in core glTF materials: base colour, metallic and roughness, normal, emission and occlusion maps, vertex
colours, cutouts (alpha mode "mask"), see-through surfaces ("blend") and double-sided surfaces. Emission strength, texture
mapping and WebP images work too. All textures of a material must use the same UV map and mapping.

Materials with the same look, images, alpha mode and sidedness become one draw call, so let a model's materials share images.
See-through surfaces cost more: each copy is a draw of its own.

`?view=gallery&only=rendering-check` shows every feature at once. The raised F must look raised on both halves of the block.

A material named `heart-glow` marks a model's glowing heart. Its centre and radius reach the shader as `MaterialPoint.heart`.
A model without one can hold an empty named `heart-marker` instead, scaled to the radius in metres, to be lit by a heart that another model draws.

## One frame

1. `shadow.wgsl` draws the shadow map: one 2048 x 2048 map, laid over what the camera sees (`shadow-fit.ts`), about 2 to 3 cm
   per texel in the game view. Only the sun throws shadows. See-through surfaces and
   visuals of kind `effect` do not.
2. `surface.wgsl` draws every model into an HDR picture (`pictureFormat(device)`, linear colours, `SAMPLES` samples per pixel). It
   reads the textures and calls `shadeMaterial(MaterialPoint, MaterialLight)` from the `materials` service. The light itself is
   in `lighting.wgsl`.
3. `finish.wgsl` applies the exposure and Khronos PBR Neutral, the view transform that the art guide uses in Blender. Where the
   light asks for bloom, `bloom.wgsl` first adds a glow around anything brighter than a surface in full sun. The game view
   has none, and then it costs nothing.

`sprites.ts` and `sprites.wgsl` draw blended shapes for effects (`Scene.drawSprite`) at the end of step 1. They belong to the
owner of `src/modules/vfx/`.

A new pass that draws into the picture outputs linear colours, with no tone mapping of its own.

| Bind group | Holds |
| --- | --- |
| 0 | `frame.wgsl`: camera, light, and the position and tint of every copy |
| 1 | The model's materials and textures |
| 2 | `skeleton/skin.wgsl`: the posed joints of every animated copy |

## Simpler versions at a distance

A `.glb` can carry simpler versions of its model (`MSFT_lod`). The Blender export adds them. For each copy, `levels.ts` picks one by
how much of the screen's height the model takes up, compared with the limits in the file (`MSFT_screencoverage`). The model's size is
the diameter of a sphere around the middle of its box in the rest pose, which is what the export measures. The shadow uses the same version.

One object of a model can have simpler versions. Everything else in the file is drawn with each of them. The last version stays on
screen however small it gets.

## Checked against Blender

`rendering-check` was rendered in Cycles with the same camera and light, without bounced light. The script is
`/mnt/project-files/rendering/blender_reference.py`. Paint, matte surfaces, normal maps and tone mapping match closely. Shadows fall in
the same places. Metal differs, because it reflects a simple sky and ground here instead of the scene around it.

## Skeletons and clips

A `.glb` with a skin or an animation becomes an animated model. All of this is in `skeleton/`.

1. **At load**, `rig.ts` turns every clip into joint matrices at 60 frames per second. Bones that no vertex follows are left
   out. Moving objects without a skin become joints too.
2. **Each frame**, `Poser` runs one compute pass, `pose.wgsl`, before anything is drawn. For each copy it blends two baked
   frames, and also the clip being left (`DrawItem.clipFrom`).
3. **Every pass that draws models** uses `Poser.vertexLayout` as vertex buffer 1 and `poser.bindGroup` as bind group 2, and
   calls `skinMatrix`. The shadow and main passes share the poses.

A model may have 256 bones that move vertices, and 4 bones per vertex. Shape keys are not supported. `idle` and `move`
repeat. The other clips hold their last pose. A clip that the model does not have shows the rest pose.

`?view=gallery&only=<id>&clip=attack` plays a clip, and `&at=0.5` freezes it at that second.

Posed test models match Blender's own result to within 0.5 mm. For 300 copies of a 19-bone robot in a crossfade, posing took
0.1 ms per frame of processor time, and 2 ms on a software graphics card. Drawing them has not been measured on a real one.

## Speed

- A map that a material does not have costs nothing, and neither do the other looks: each mix of maps and look gets its own pipeline.
- Speed has not been measured on a real graphics card.
- Copies are skipped when neither they nor their shadow can be in view.
- The picture is `rg11b10ufloat` where the device offers it, which halves its memory traffic against `rgba16float`. It has
  no alpha, so a pass must not read back the picture's alpha.
