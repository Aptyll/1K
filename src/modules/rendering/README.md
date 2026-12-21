# Rendering

Owner: nobody yet

Supplies the `renderer` service, on WebGPU with no engine. It draws copies of a visual together, so a crowd of one unit is cheap.

`sprites.ts` and `sprites.wgsl` draw blended shapes for effects (`Scene.drawSprite`). They belong to the owner of `src/modules/vfx/`.

Not done yet: textures, skeletons and clips (`DrawItem.clip`), shadows, transparent models and post-processing.
