# Lighting

Owner: thread "Build in-game lighting"
Next: check the shadows once the renderer has them, and keep the game matching the shared benchmark scene

Supplies the `lighting` service: key, fill and rim light, ambient light, fog and exposure.

| Light | Job |
| --- | --- |
| Key | The sun. Warm, on the camera's left, and the only light with shadows. |
| Fill | Lights the faces that the key misses, which are mostly the robots', because they look right. |
| Rim | Traces outlines from behind, so that dark parts stand out from dark ground. Off by day, where it adds almost nothing. |
| Sky and bounce | Ambient light from above and from the ground. |

## Adding a look

A look is one file, `presets/<id>.ts`, found automatically. Copy `clear-day.ts`, the default.
The others are `last-light` (dusk) and `moonlit` (night). Angles and
strengths are those of `LIGHT` in the shared benchmark scene, so a look tuned in Blender carries over.
Its rim needs more strength here, because the game's rim only touches outlines.

    npm run screenshot -- screenshots/look.png "light=<id>&seed=5" 20

`npm run check` tests every look. The top, flank and front of a unit in its side's main colour must be at
least 15 lightness points from both roads, a pale shell must not wash out to white, and dark parts and
shadows must not turn black. The numbers come
from `shade.ts`, which repeats the shader's matte light, so change both together.

## Before you call a look done

Beginner mistakes to check for, in the game view and never only close up:

1. **Lights without a job.** Turn each one off. If you cannot see what is missing, remove it.
2. **Black shadows.** Look for the ground's colour inside them. Raise the sky rather than the fill.
3. **Everything equally bright.** Look at it in gray. Units come first, and the road comes last.
4. **Only good close up.** Shrink the picture to 480 pixels wide. Can you still count the units and tell the sides?
5. **Glow that hides weak shapes.** Turn emission and bloom off. The unit must still read.

## Match with the renderer

Checked on 2026-12-21 against pull request 9 in the game view: `shade.ts` puts both roads within 2 lightness
points of the picture. It leaves out highlights, the rim and textures. Check again when the shader's light changes.

Still to come from the renderer: shadows from the key, and bloom.
