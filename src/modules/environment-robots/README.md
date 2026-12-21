# Stone road and bridge

Owner: thread "Build robot-side environment art"

The road, its curbs and posts, and the bridge, for everything inside |z| = 7. They belong to neither side, so they are placed
once and stay the same all match. The folder keeps its old name until the meadow and the gorge are in too.

- `field-road` is 42 m long and repeats without a seam. Its slabs are large and close in tone, because the road is the
  calmest thing on screen: units are judged against it.
- `field-bridge` is the arch, down to y = -8.5, and the parapets on it. Its ends run into the banks, out to |x| = 9.
- `field-post` is the halfstone, a boundary stone split in two: one half cut square, the other round, leaning together like two hands. It is the one shape to
  remember from this world. Posts stand in the middle of strips and stay under 1.2 m, so they never hide a unit.
- `tools/art/stone_road.py` builds all three. The colours are at the top of that file and come from `docs/art/GUIDE.md`.

There are no marks for building plots, because those show only while a player is placing something.

Next: check the seams once the gorge (`battlefield`) and the meadow (`environment-nature`) are in.
