# Blender to the game

Owner: thread "Automate Blender to game export". `materials.py` belongs to "Create stylized game shaders", and
`benchmark/` to "Direct art into one shared scene".

One command turns a Blender model, or a piece from the benchmark scene, into a checked game file:

    pip install bpy==5.3.1 numpy
    python tools/art/export_glb.py piece.blend src/modules/<module>/content/<id>/<id>.glb --kind unit

It writes `<id>.glb` and, the first time, `visual.ts` beside it. Then look at it in the game:

    npm run screenshot -- screenshots/look.png "view=gallery&only=<id>&heading=50"

With Blender installed: `blender -b piece.blend -P tools/art/export_glb.py -- <path>.glb --kind unit`. A script that
builds a model can call `export(path, kind="unit")`. The `.blend` and the open scene stay as they are.

## What it does

1. Takes everything that is visible in renders, with modifiers and instances, and joins it into one mesh.
2. Simplifies it to the most triangles that its kind and height allow, and copies the smooth shading of the detailed
   model. Dense sculpts are fine as sources: 600,000 triangles take about 20 seconds.
3. Keeps materials that the game can read: plain values, images and Color Attribute nodes. If any other nodes are used,
   it bakes the look into vertex colours and says what is lost. Shade in corners is added too, except on materials with a
   shared look, because the game shades those itself.
4. Adds up to two simpler versions for the distance, and measures the size below which each strays less than a pixel.
5. Checks the result against [`limits.json`](limits.json). A model that fails is not written, and an earlier file stays.

| Option | Use |
| --- | --- |
| `--kind` | `unit`, `building`, `prop` or `effect`. Needed only until there is a `visual.ts`. |
| `--collection NAME` | Export one collection of a larger file. |
| `--triangles N` | Simplify further than the limit. |
| `--look colors` | Bake vertex colours even if the game can read the materials. |
| `--look textures` | Bake into images instead, for large surfaces seen up close. Much slower and larger. `--texture-size` is 512. |

## What a model needs

- Metres, standing on Z = 0 at the origin, facing -Y. Every face has a material that ends in one Principled BSDF.
- Material names from `src/contracts/material-names.json`, once it exists, get a special look. Others get a note.
- **Colour patterns** need enough triangles in vertex colours. Make sharp lines a material of their own.
- **A part lit by another model's heart**, such as a base's shield, needs an empty named `heart-marker` at the heart's centre, with its
  scale set to the heart's radius in metres. A hidden one is left out.
- **Thin leaves** need thickness, or a material without backface culling.
- **To animate:** one skeleton, with its transforms applied. Weight parts to bones, or parent them to a bone. Clips are
  actions named `idle`, `move`, `attack`, `hit`, `death` or `spawn`, and `idle` and `move` end as they start. A skeleton
  without clips is left out, and the model keeps its current pose.

If the automatic version loses something that matters, simplify that part by hand in Blender. Shape keys are not animated.

## In the file

- Each material keeps its name and its own colour. Vertex colours and textures only hold what varies on top.
- The scene holds the full model. Its node lists the simpler ones in `extensions.MSFT_lod.ids`, and `extras.MSFT_screencoverage`
  says when to use them: below that size, as the diameter of a sphere around the model divided by the height of the screen.

## Checks

`npm run check` tests every committed model. `node tools/art/check-models.mjs` also prints sizes and notes. After changing the
exporter, run `python tools/art/test_export.py` and rebuild the sample with `python tools/art/export-check.py`.
