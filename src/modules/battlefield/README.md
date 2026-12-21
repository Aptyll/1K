# Battlefield

Owner: thread "Design battlefield concept art"

The river gorge under the bridge, and the pair of posts that marks the front line. One world, the same on both banks: the
land does not show who holds it, the posts do.

- `tools/art/battlefield.py` builds every `.glb` here. The world's colours in it belong to "Design lighting presets".
- `field-gorge` is the river at `RIVER_Y` and the cliffs on both banks, for |z| from 6.6 to 46. The bridge fills the middle.
  The cliffs start 0.3 m behind `gorgeEdgeX` in the contracts, 0.5 m down, so the meadow's lip hangs over them.
- `field-post-far` rises over a crowd, up to 5.6 m. `field-post-near` stays about 1.2 m tall, so it does not hide the
  fight. Robots' banner is a straight shield with a chevron on the left, nature's a leaf on the right, so the sides
  differ in shape as well as colour.
- The posts lean up to 2.5 m into a strip that is being taken, and slide the rest of the way when it falls.
- `field-ground` and `field-strip` are placeholders. They go when the road and the meadow cover the field.

Next: put the banners on the road's curb post, then remove the placeholder ground.
Blocked: the road and meadow pull requests come first.
