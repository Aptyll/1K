# Nature units

Owner: thread "Design plant units, sleek modern style" (nature look lead). Giant: thread "Model a polished nature character"

How nature units look. One folder per unit in `content/`, with ids that start with `nature-`.

| Id | Name | Job | Built by |
| --- | --- | --- | --- |
| `nature-runner` | Sickleleaf | Fast melee, 1.35 m | `tools/art/nature_runner.py` |
| `nature-shooter` | Burrsling | Lobs a burr that hits an area, 2.1 m | `tools/art/nature_shooter.py` |
| `nature-tank` | Living ram | Shoves the front line, 2.7 m | `tools/art/nature_tank.py` |
| `nature-giant` | | Stand-in shapes for now | |

## Making another nature unit

`tools/art/nature_kit.py` holds the shared leaves, limbs, colours and shading. A unit is one short script on top of it, and
running that script writes the `.glb`. Two materials cover every unit: `nature-surface`, whose colours and soft shadows are
in the vertex colours, and `nature-light` for blossom pink. There are no textures.

- Leaves carry the shape. Each is thick, with a bevelled edge, and overlaps the next.
- Plum limbs are twisted strands fused into one skin, so they look grown.
- Push the pose and one oversized shape: the ram's horns, the sickleleaf's blades, the burrsling's burr.
- Light only what matters: eyes, and the edge that does the unit's job.

Next: skeletons and clips, with the animation threads.
