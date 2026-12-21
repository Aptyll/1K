# Robot environment

Owner: thread "Build robot-side environment art"

The lane, curbs and yards on every strip that robots hold, out to |z| = `FIELD.halfWidth`. `land.ts` places them and
rebuilds them when the border moves.

- One model per strip, 7 m long. Strips repeat without a seam, and the road ends square at the border.
- Plots are left clear for buildings. The two bridge strips have no yard, and the land beside them ends in a retaining wall.
- Nothing here glows, and nothing is lighter than the curbs. Pearl is for units.
- `tools/art/robot_ground.py` builds every `.glb`. The colours are at the top of that file.
- Everything sits 7 cm up until the battlefield's placeholder ground is gone (`LIFT` in `land.ts`).
