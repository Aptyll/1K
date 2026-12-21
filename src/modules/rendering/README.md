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

A material named `heart-glow` marks a model's glowing heart. Its centre and radius reach the shader as `MaterialPoint.heart`.

## One frame

1. `shadow.wgsl` draws the shadow map: one 2048 x 2048 map, laid over what the camera sees (`shadow-fit.ts`), about 2 to 3 cm
   per texel in the game view. Only the sun throws shadows. See-through surfaces and
   visuals of kind `effect` do not.
2. `surface.wgsl` draws every model into an HDR picture (`pictureFormat(device)`, linear colours, `SAMPLES` samples per pixel). It
   reads the textures and calls `shadeMaterial(MaterialPoint, MaterialLight)` from `standard-look.wgsl`. The light itself is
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
| 2 | Free for poses |

## Checked against Blender

`rendering-check` was rendered in Cycles with the same camera and light, without bounced light. The script is
`/mnt/project-files/rendering/blender_reference.py`. Paint, matte surfaces, normal maps and tone mapping match closely. Shadows fall in
the same places. Metal differs, because it reflects a simple sky and ground here instead of the scene around it.

Not done yet: skeletons and clips (`DrawItem.clip`), and simpler models at a distance. Speed has not been
measured on a real graphics card.

## Speed

- A map that a material does not have costs nothing: each mix of maps gets its own pipeline.
- Copies are skipped when neither they nor their shadow can be in view.
- The picture is `rg11b10ufloat` where the device offers it, which halves its memory traffic against `rgba16float`. It has
  no alpha, so a pass must not read back the picture's alpha.
