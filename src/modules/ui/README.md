# In-match HUD

Owner: thread "Design in-match HUD"

What a player reads during a match. It takes the mouse only on the minimap, the fight marker and the end screen, and no keys.

| Where | What |
| --- | --- |
| Top centre | Core health, clock, and the lane as one line with the border on it |
| Under it | One warning or hint at a time. Larger for 5 seconds when a shield breaks, with what it means for you |
| Middle | The result, the likeliest reason for it, gold and losses of both sides, and how the border moved. With "Play again" and "Back to lobby", once the match is over. After a win against the computer alone, also the next harder level |
| Top right | Your gold and income |
| Top left | Teammates and their gold, only when you have some |
| Left or right edge | "Fighting", when a fight is out of view. A click moves the camera there |
| Bottom left | Minimap, with larger marks for giants. Left click or drag moves the camera, right click orders the selected units. A red ring closes in on each alert, and a tip names the key that jumps there until the player has used it |
| Bottom centre and right | Left free for `src/modules/build-panel/` |

- **`match-view.ts`** turns the match into what the HUD shows. When the rules change, change only this file.
- **`match-story.ts`** counts during the match, and picks the one reason to name at the end. What the player can change comes first. Says nothing about a match of under two minutes.
- **`hud.css`** sets the shared look on `:root`. Other interface modules may use the `--hud-*` variables.
  Size everything in multiples of `--hud-u`, which is 1 px on a 1080p screen.
- **Telling sides apart:** robots are cream, square and cut at the corners. Nature is green, round and
  leaf-shaped. Never rely on colour alone.

The font is Barlow Semi Condensed, under the licence in `barlow-license.txt`.
