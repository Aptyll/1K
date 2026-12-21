# In-match HUD

Owner: thread "Design in-match HUD"

What a player reads during a match. It takes the mouse only on the minimap, and no keys.

| Where | What |
| --- | --- |
| Top centre | Core health, clock, and the lane as one line with the border on it |
| Top right | Your gold and income |
| Top left | Teammates and their gold, only when you have some |
| Bottom left | Minimap. Left click or drag moves the camera, right click orders the selected units |
| Bottom centre and right | Left free for the building panel |

- **`match-view.ts`** turns the match into what the HUD shows. When the rules change, change only this file.
  Shields, waves, land strips and the damage bonus are already drawn, and stay hidden until it supplies them.
- **`hud.css`** sets the shared look on `:root`. Other interface modules may use the `--hud-*` variables.
  Size everything in multiples of `--hud-u`, which is 1 px on a 1080p screen.
- **Telling sides apart:** robots are cream, square and cut at the corners. Nature is green, round and
  leaf-shaped. Never rely on colour alone.
- **`placeholder-build.ts`** is temporary. Delete it once the building panel works.

The font is Barlow Semi Condensed, under the licence in `barlow-license.txt`.
