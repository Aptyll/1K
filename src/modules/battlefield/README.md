# Battlefield

Owner: thread "Design battlefield concept art"

The river gorge under the bridge, and the pair of posts that marks the front line. One world, the same on both banks: the
land does not show who holds it, the posts do.

- `tools/art/battlefield.py` builds every `.glb` here. The world's colours in it belong to "Design lighting presets".
- `field-gorge` is the river at `RIVER_Y` and the cliffs on both banks, for |z| from 6.6 to 46. The bridge fills the middle.
  The cliffs start 0.3 m behind `gorgeEdgeX` in the contracts, 0.5 m down, so the meadow's lip hangs over them.
- `field-post-far` rises over a crowd, up to 5.6 m. `field-post-near` stays about 1.4 m tall, so it does not hide the
  fight. Robots' banner is a straight shield with a chevron on the left, nature's a leaf on the right, so the sides
  differ in shape as well as colour.
- The posts lean up to 2.5 m into a strip that is being taken, and slide the rest of the way when it falls.
- The posts stand on a slim version of the road's split boundary stone, its square half on the robots' side.
- `field-cap-robots` and `field-cap-nature` are inlays in the road's posts: orange with a chevron on the square half where
  robots hold the land, green with a leaf on the round half where nature does. They change as the banners pass. The ground itself never changes.
- `field-line` is a thin, quiet inlay across the road between the banners. Without it, a stranger took the river for the border.
