# Nature units

Owner: threads "Design plant units, sleek modern style" (tank, runner, shooter) and "Model a polished nature character" (giant), each for the content folders it creates

How nature units look. One folder per unit in `content/`, with ids that start with `nature-`. The first four are
`nature-tank`, `nature-runner`, `nature-shooter` and `nature-giant`. The art guide is `docs/art/GUIDE.md`.

| Id | Name | Job | Built by |
| --- | --- | --- | --- |
| `nature-runner` | Sickleleaf | Fast melee, 1.35 m | `tools/art/nature_runner.py` |
| `nature-shooter` | Burrsling | Lobs a burr that hits an area, 2.1 m | `tools/art/nature_shooter.py` |
| `nature-tank` | Living ram | Shoves the front line, 2.7 m | `tools/art/nature_tank.py` |
| `nature-giant` | Hollowmane | Huge horn sweep, 4.2 m | Source in the project files, `art-source/units-nature/hollowmane/` |

## Making another nature unit

`tools/art/nature_kit.py` holds the shared leaves, limbs, colours and shading. A unit is one short script on top of it, and
running that script writes the `.glb`, with simpler versions for the distance. It uses three shared looks from the materials
module: `leaf`, `creature-bark` for limbs and horns, and `blossom-glow`. Colours are painted on the mesh, the game does the
shading, and there are no textures. The ram and the burrsling still have the older `nature-surface` and `nature-light`, with
painted shadows, until they are built again.

- Leaves carry the shape. Each is thick, with a bevelled edge, and overlaps the next.
- Plum limbs are twisted strands fused into one skin, so they look grown.
- Push the pose and one oversized shape: the ram's horns, the sickleleaf's blades, the burrsling's burr.
- Light only what matters: eyes, and the edge that does the unit's job.
- Judge a small unit as a group of ten at play size, not alone. The first sickleleaf had many equal leaves and read as
  "a walking salad". Now one pale face leads, two blades follow and the body stays dark.

Each unit script also lists its bones. The four-legged ones use the names of the shared four-legged motion, and leaves follow
one bone each. In the shooter, `burr` is a bone of its own, so it can be hidden while the burr is in the air.

Next: clips, from the animation thread.
