# Camera

Owner: thread "Build the game camera"

Supplies the `camera` service. Controls says what the player asks for, and this module decides how the view moves.
It listens to no mouse or keys of its own.

| | |
| --- | --- |
| Angle | 48 degrees down, always. The same angle and lens as the shared art scene. |
| Zoom | 48 m of lane to start with, from 24 m to 64 m, in steps of 10%. 48 is the closest that fits every row of build plots between the panels. Zooms on the middle of the screen. |
| Screen shape | Wider than 16:9 shows more lane. Narrower keeps the 48 m and shows more ground above and below. |
| Scrolling | 1.1 screen widths a second at any zoom, before the player's speed settings. Dragging holds the ground under the pointer. |
| Jumping | `controls.lookAt` cuts there at once, with no flight. |
| Turning | Up to 45 degrees while the key is held, then back. |
| Limits | Stops a little past the field. Zooming out near an end slides the view in, and zooming back returns it. |
| Opening | Your base at one side, your half of the lane ahead. A match nobody plays, as behind the lobby, follows the fighting until someone moves the camera. |
| Shake | Only when a core falls, or a shield breaks or a giant dies in view. At most about 9 pixels at 1080p, never adds up, and is off with "reduce motion". |

`rig.ts` holds the movement, `shake.ts` the shake, and `index.ts` connects them to the match. The numbers to tune are at the
top of each file.
