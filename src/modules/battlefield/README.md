# Battlefield

Owner: thread "Design battlefield concept art"

The gorge under the bridge, the land beyond |z| = `FIELD.halfWidth`, and the moving border between the sides.

- `field-gorge` is built by `tools/art/battlefield.py`. It is the darkest thing on screen on purpose, so the bridge and
  the units stand out. Its colours fade to blue with depth, because the game has no fog.
- `field-ground` is plain land with the gorge left open. The environment modules draw their ground on top of it.
- The border line and posts are placeholders until the look of the border is decided.
