# Land

Owner: thread "Build nature-side environment art"

The meadow, trees, bushes and rocks on both banks of the river. The land belongs to neither army and never changes, so
everything here is drawn once with `addStatic`. The road is in `environment-robots`, the gorge and river in `battlefield`.

- `field-meadow` is one bank, out to |z| = 45 and |x| = 85. The other bank is the same model turned round. The grass rolls
  over the cliff edge, and tucks 10 cm under the curbs of the road.
- **The tree** has one outline that belongs to this game: a trunk that swings from side to side, with an upswept crescent
  of leaves at each swing. Keep its heading near 0, so that the camera sees the crescents from the side.
- `scenery.json` lists what stands on nature's bank: visual, x, z, heading, scale. The robots' bank mirrors it. Tests keep
  the road, the river, the building plots and the camera's view clear.
- Few elements, big calm shapes. If something here catches the eye before a unit does, take it out.
- `tools/art/environment-nature/export.py` builds every model. The colours come from "The world" in `docs/art/GUIDE.md`.
- The cliff edge is `gorgeEdgeX` in `@contracts`. `edge` in `tools/art/environment-nature/pieces.py` repeats it, so change
  both and export the meadow again.
