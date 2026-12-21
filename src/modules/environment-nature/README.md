# Nature environment

Owner: thread "Build nature-side environment art"

The ground, curbs, plants and rocks on every strip of land that nature holds, out to |z| = `FIELD.halfWidth`. It follows
the border.

- `nature-strip` and `nature-strip-b` take turns as 7 m strips with yards, `nature-bridge` is the bare road of a bridge
  strip, and `nature-bank` the cliff where the valley floor ends at the gorge.
- The road is grown, not paved: flat roots lapping over each other, bark brown so the lane stands apart from the green yard.
- `nature-moss` and `nature-moss-long` are broad sweeps on the yard, laid over the joint between two strips to hide it.
- Ground colours end in real edges of the mesh, never in a blend, so they stay crisp. Keep the heading of moss near 0: its
  lit edge belongs on the far side.
- Plants are one family: big leaves laid along a curl. `plants.json` says where they stand: `strips` per strip, `joints` across the joint with the strip before, in turn. They keep
  off the building plots, and nothing near the camera is taller than 1.2 m.
- No scenery glows. Pink light means the core or a creature.
- `tools/art/environment-nature/export.py` builds every `.glb`. Colours are in its `palette.py`. The vertex colour alpha of
  plants goes from 0 where they are fixed to 1 at the tip, ready for sway.
- Everything sits 5 cm up, because the placeholder ground of the battlefield module still covers the lane.

Next: sway, and the foliage look once it is on main.
