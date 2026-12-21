# Bases and buildings

Owner: thread "Design faction bases and buildings"

How both cores and every building look, and drawing the ones in the match. A building's id matches its rules.

## The cores

- **Sunhold** (`robot-base`): three dark arms carry pearl armor round a captive sun. Its ring of flames is `robot-sun`,
  which turns (`sun.ts`).
- **Firstfrond** (`nature-base`): a giant fern uncurls round a living seed, with a mane of leaves that shrinks
  into the curl. Three leaves close over the seed.

The heart is the only thing on a core that glows strongly. Each shield is a visual of its own, drawn at the core's
position and heading. Number 1 is nearest the enemy and breaks first. A broken shield stays for 0.25 s, very bright,
and then vanishes, so the blast effect should hide that moment.

For effects, in the model's own space (metres, Y up, facing +Z), before the core's heading:

| | Robots, heading 0.4 | Nature, heading -0.15 |
| --- | --- | --- |
| Centre of the heart | (0, 3.02, 0) | (-0.34, 2.17, -0.03) |
| Radius of the heart | 0.8, or 1.45 with its flames | 0.55 |
| Shields | Armor 0.9 to 4.7 m up, 1.3 to 2.8 m from the axis, at +X, -Z and -X | In front of the heart, at 205, 85 and 325 degrees round it |

`python tools/art/bases.py` builds these models. It needs `pip install bpy==5.3.1 numpy`. The surfaces are
the shared looks, and vertex colours hold only the design's own colour changes.

## The other buildings

`tools/art/robot_buildings.py` and `tools/art/nature_buildings.py` build five each. Each is the big version of what its unit is known for.

| Building | Shape |
| --- | --- |
| `robot-tank-foundry` | A vault under three thick shells, shut by a great shield |
| `robot-runner-foundry` | A drawn crescent over three launch rails |
| `robot-shooter-foundry` | One heavy barrel in an open cradle, with a pearl hoop over it |
| `robot-giant-foundry` | One huge fist on its dock, with the heart in the back of the hand |
| `robot-harvester` | A low ring of mirrors round one bead of light |
| `nature-tank-grove` | A low leafy back that carries two thick, pale, curled horns |
| `nature-runner-grove` | Two great sickles that close over three buds |
| `nature-shooter-grove` | A forked root drawn like a slingshot, with one great burr |
| `nature-giant-grove` | A rooted arch under great leaves, with a glowing bud inside |
| `nature-harvester` | Three cups of nectar in a low bed of leaves |

`buildingPose()` in the contracts says where one stands, how it turns and how large it is. Nature's growth does not show yet.

Levels 2 and 3 each add one big part, in a model of its own such as `robot-tank-foundry-2`, drawn over the ones before:

| | Level 2 | Level 3 |
| --- | --- | --- |
| Robot tank | A taller shell behind | A standing shield on each side |
| Robot runner | A wider crescent | A third crescent, wider again |
| Robot shooter | A second hoop | A third hoop |
| Robot giant | A guard blade on each side | A hoop over the forearm |
| Robot harvester | Two outer mirrors | Two more |
| Nature tank | Its horns grow thicker and longer | They grow into a full curl |
| Nature runner | A taller pair of sickles behind | One more pair, taller again |
| Nature shooter | A small burr | One more |
| Nature giant | A higher mane | A bud at each foot |
| Nature harvester | Two outer cups | Two more |

A building that its core's shield protects (`shielded`) takes on its heart's light every 3.5 seconds (`shield-glow.ts`), so that
players see why units pass it by. Neighbours take turns.

When a core's blast destroys a building, it stands until the wave reaches it (`falling.ts`).

A building that goes up or gains a level springs to its new size within half a second, in a flash of its heart's light, and its
newest part grows out of it (`rising.ts`).

Nature's growth and the robots' links do not show on a building, because they rarely change what a player does. The design lead agreed.
