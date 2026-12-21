# Nature units

Owner: thread "Design plant units, sleek modern style" (nature look lead). Giant: thread "Model a polished nature character"

How nature units look. One folder per unit in `content/`, with ids that start with `nature-`.

| Id | Role | Built by |
| --- | --- | --- |
| `nature-sickleleaf` | Runner, 1.35 m | `tools/art/nature_sickleleaf.py` |
| `nature-ram` | Tank, 2.7 m | `tools/art/nature_ram.py` |
| `nature-sprout` | Placeholder id in the rules, shown as the sickleleaf | |

## Making another nature unit

`tools/art/nature_kit.py` holds the shared leaves, limbs, colours and shading. A unit is one short script on top of it, and
running that script writes the `.glb`. Two materials cover every unit: `nature-surface`, whose colours and soft shadows are
in the vertex colours, and `nature-light` for blossom pink. There are no textures.

- Leaves carry the shape. Each is thick, with a bevelled edge, and overlaps the next.
- Plum limbs are twisted strands fused into one skin, so they look grown.
- Light only what matters: eyes, and the edge that does the unit's job.

Next: the shooter, then skeletons with the animation threads.
