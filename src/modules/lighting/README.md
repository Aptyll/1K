# Lighting

Owner: thread "Build in-game lighting"

Supplies the `lighting` service: key, fill and rim light, ambient light, fog and exposure.

| Light | Job |
| --- | --- |
| Key | The sun. Warm, high on the camera's left, and the only light with shadows. |
| Fill | Lights the faces that the key misses, which are mostly the robots', because they look right. |
| Rim | Traces outlines from behind, so that dark parts stand out from dark ground. |
| Sky and bounce | Ambient light from above and from the ground. |

## Adding a look

A look is one file, `presets/<id>.ts`, found automatically. Copy `clear-day.ts`, the default. Angles and
strengths are those of `LIGHT` in the shared benchmark scene, so a look tuned in Blender carries over.
Its rim needs more strength here, because the game's rim only touches outlines.

    npm run screenshot -- screenshots/look.png "light=<id>&seed=5" 20

`npm run check` tests every look. The top, flank and front of a unit in its side's main colour must be at
least 15 lightness points from the ground, and a pale shell must not wash out to white. The numbers come
from `shade.ts`, which repeats the shader's matte light, so change both together.

## Waiting on the renderer

The renderer does not use `fill`, `rim`, `exposure` or `bloom` until "Render textures and shadows" adds them.
