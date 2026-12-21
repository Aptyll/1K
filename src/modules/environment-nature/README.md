# Nature environment

Owner: thread "Build nature-side environment art"

The lane, curbs, yards and props on the right half (x > 0), out to |z| = `FIELD.halfWidth`.

- The road is grown, not paved: flat roots lying side by side, which split and grip the machine paving at x = 0.
- Build slots stay open: plants stand beyond |z| = 13, and nothing near the camera is taller than 1.2 m.
- No scenery glows. Pink light means the core or a creature.
- `tools/art/environment-nature/export.py` builds every `.glb` and `dressing.ts`. Colours are in its `palette.py`, places in
  its `layout.py`.
- Everything sits 5 cm up, because the placeholder ground of the battlefield module still covers the lane.

Next: bolder, more stylized foliage.
