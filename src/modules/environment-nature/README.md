# Nature environment

Owner: thread "Build nature-side environment art"

The ground, curbs, plants and rocks on every strip of land that nature holds, out to |z| = `FIELD.halfWidth`. It follows
the border.

- `nature-strip` is one 7 m strip with yards, `nature-bridge` the bare road of a bridge strip, and `nature-bank` the cliff
  where the valley floor ends at the gorge. Each repeats without a visible seam.
- The road is grown, not paved: flat roots lying side by side. It is the calmest thing on screen.
- Plants are one family: big leaves laid along a curl. `plants.json` says where they stand, per strip and in turn. They keep
  off the building plots, and nothing near the camera is taller than 1.2 m.
- No scenery glows. Pink light means the core or a creature.
- `tools/art/environment-nature/export.py` builds every `.glb`. Colours are in its `palette.py`. The vertex colour alpha of
  plants goes from 0 where they are fixed to 1 at the tip, ready for sway.
- Everything sits 5 cm up, because the placeholder ground of the battlefield module still covers the lane.

Next: sway, and the foliage look once it is on main.
