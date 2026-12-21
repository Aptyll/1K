# Art guide

Working rules for everyone who makes something you can see. Status: the art director's working direction, open to change. Where it and the game director disagree, the game director wins.

## The world

**One consistent world that belongs to neither side.** An old stone road and bridge cross a river valley, with the same meadow, rock and muted golden trees from end to end. The two armies came here to fight over it. Only units, cores, buildings and one small pair of banners at the front line show who is who, and the ground never changes sides. The picture to build from is `/mnt/project-files/one-world/one-world.png`. It is bright and adventurous. No horror, clockwork, steampunk, gnomes or glowing mushrooms.

**Do not over-design it.** That is the game director's brief for the world: few elements, big calm shapes, no added detail for its own sake. If a piece of scenery catches your eye before a unit does, simplify it or take it out.

Test every unit and building against one idea: robots are **assembled**, nature is **grown**.

| Shared world | Color |
|---|---|
| Road stones, joints | `#4B4A49` to `#52504E`, `#383736` |
| Curbs, posts | `#6E6A63` and `#67635C`, `#787268` |
| Meadow, lighter patches | `#586539`, `#606D3D` |
| Rock | `#6E675E`, `#5C564F` |
| Bushes | `#4D5A30`, `#586234` |
| Tree crowns, trunks | `#6B5D2C`, `#776830` and `#837337`, `#54443A` |
| Water | `#2F6470` |

Nothing in the world is as light as a robot or as vivid as a creature. Trees are a muted ochre: golden enough that creatures never blend into them, dull enough that they never compete with a robot's heart. No scenery glows.

## Stylized is the goal

**We commit fully to stylized. Reality is what we study, not what we copy.** Look at real things to learn how they are built, grow, wear and catch light. Then simplify and exaggerate what you learned.

The trap is the middle: a simple shape with realistic surface, light or shadow on it. It looks like an unfinished realistic picture, not a finished stylized one. For every piece, ask which parts are still in that middle.

| Stuck in the middle | Fully stylized |
|---|---|
| Real proportions | One feature pushed until it is almost too much, the rest made simpler |
| A plain ball or box with fine surface noise | A designed shape with flat, clean surfaces |
| Hundreds of thin blades or leaves | A few big leaf clumps with one clear outline each, and light tops with dark undersides |
| Realistic liquid, grass, bark or rock texture | Two or three flat tones in planned shapes |
| Gray or black shadows | Colored shadows, the same cool tint across the whole field |
| Smooth realistic glow on a sphere | A core with a drawn shape inside and a clear, stepped falloff |
| Detail copied from a photo | Detail placed on purpose, at the focus only |
| Neutral standing pose | A pose with an attitude: who is this, and what does it want? |

Units improve through stronger poses, proportion and personality, not through more detail.

## The look

Smooth, confident shapes with a soft sheen, large calm surfaces and a little light where it matters. The two pieces that set the bar:

- **Robots:** the pearl robots, `/mnt/project-files/robots-luminous-arcane/lineup-first-look.png`, and the shield guardian, `/mnt/project-files/robots-sleek/guardian-game-view.png`. Clean pearl shells around a warm glowing heart. A bigger heart means a stronger unit.
- **Nature:** the living ram, `/mnt/project-files/plants-sleek/living-ram-shared-scene.png`. Overlapping leaves and petals over muscle and root.

| | Robots (left) | Nature (right) |
|---|---|---|
| Shapes | Clean arcs and shells with visible gaps, symmetrical | Continuous curves, overlapping leaves, slightly uneven |
| Stance | Upright, balanced, held up | Low, long, weight forward |
| Main color, 60% | Pearl `#EAE7EF` | Jade `#35B07A` |
| Second, 25% | Graphite `#23242F` | Plum wood `#4A2A3C` |
| Accent, 10% | Orange paint `#D9601F`, mostly on buildings | Pale leaf tips `#DDEFA0` |
| Light, 5% | Amber heart `#FFA12B`, violet working light `#8A78F0` | Blossom pink `#FF4FA8` |

For red-green colorblind players the two armies can look alike in average color, so every unit also has a ring on the ground in its side's color and shape: a segmented ring for robots, a leafy one for nature. These rings are thin and quiet. While a unit is selected, a solid, brighter ring takes the side ring's place, with a thin dark edge on both sides so it shows on any ground. Selection and health bars stay green for yours and red for the enemy, as strategy players expect. The controls module draws both rings. Violet against pink must never carry meaning on its own.

Deep plum is almost as dark as the road, so creatures use the shared `creature-bark` look, which lightens surfaces that face up. Keep its base color at `#4A2A3C` and do not paint a lighter top. Trees and other scenery use `bark`, which stays dark so they sit behind the units. Model a few long grooves on big trunks and leave small parts such as horns plain.

Nature is never mostly white or cream, because the robots are. Nature never glows violet. Nobody glows cyan.

Horns, faces and leaf tips of creatures stay pale yellow-green, because they show which way a creature faces. For people without blue cones some creatures come close to pearl. Cooler greens were tried on Hollowmane and did not help, so the rings carry the side there, and a color blind setting is the next thing to try.

Meridian, the robot giant, is the one two-tone robot: a warm gray body, darker than pearl, with a pearl crest and fists. Pearl on pearl hid it among the smaller robots. Keep the gray clear of beige.

## It runs in a browser

People click and play at once, on an ordinary laptop, with up to 300 units on screen.

- Get quality from shape, shared materials and light, not from textures or triangle counts.
- Use the shared materials: name the Blender material after a look, such as `pearl-shell` or `leaf`, and the game does the rest. `tools/art/materials.py` makes them and `src/modules/materials/README.md` lists them. Blender-only shader tricks do not survive export.
- Judge color and light in the game. Blender only shows a preview.
- Do not paint shadow, edge light or glow into vertex colors, because the looks add them.
- `heart-glow` is for the one heart only. Use `lamp-glow` for any other light.
- Color changes within a part go in vertex colors where the renderer supports them, not in a texture.
- Triangles, at most: runner 3,000, shooter 5,000, tank 8,000, giant or building 15,000. The tech lead owns the size and speed budgets in `CONTRIBUTING.md`, and those win.
- Dense sculpts are fine as sources. The game version is what counts as done.

## What the camera taught us

- Units cross the screen **sideways**, seen from above. A flat shield, face or chest emblem that points forward becomes a sliver. Put the signature on the **top and flank**.
- The top of each unit needs its own readable shape and its lightest color. All-dark legs vanish on the road.
- A tank is about 125 pixels tall on a 1080p screen at the default zoom, and a runner about 62. Anything thinner than 0.1 m disappears.
- Big, medium and small shapes at about 70 / 25 / 5. Leave at least half of each unit calm, with one focal point.
- Units fight in crowds, and many equal leaves or plates merge there. Give each unit one clear face or front, two or three big shapes and a calm, darker body behind them.
- The road is the calmest thing on screen: low contrast, low saturation, no glow.

## Sizes and camera

Exact values are in `src/contracts/world.ts`, which wins.

- **Lane:** 12 m wide in 4 x 4 m tiles, 1 m curbs, yards out to 19 m. The front line starts at X = 0.
- **Strips:** land changes hands in strips 7 m long, but its look stays the same. Each has two building plots on the far side of the lane and one low plot on the camera side. The two center strips, X -7 to 7, have no plots: that is the open river. Plots look the same for both sides.
- **Heights:** runner 1.35 m, shooter 2.1, tank 2.7, giant 5.4. Long creatures stay under 4.2 m. Buildings: 5 m tall at most, 5.5 x 4 m on the ground.
- **Camera side of the lane:** nothing taller than 1.2 m, harvesters included, or it hides the fight. The near front line banner may reach 1.4 m, because it is thin.
- **Facing:** model facing -Y in Blender, origin on the ground between the feet.
- **Camera:** 48 degrees down, long lens, 48 m of lane across by default. Players can zoom in to 24 m. **Light:** one sun from the camera's upper left, soft cool rim, Khronos PBR Neutral color.

## Who makes what

One owner per piece. Owners ask each other for help, hand work over freely, and say so here through the art director.

| Slot | Owner | Piece |
|---|---|---|
| `robot-tank` | Model a polished robot character | The gate bearer, in pearl with the violet gate |
| `robot-runner`, `robot-shooter`, then `robot-giant` | Design robot units, luminous arcane style (**robot look lead**) | Glint, Longlight, Meridian |
| `nature-tank`, `nature-runner`, `nature-shooter` | Design plant units, sleek modern style (**nature look lead**) | The living ram, Sickleleaf, Burrsling |
| `nature-giant` | Model the nature giant character | Hollowmane |
| `landmark-robot`, `landmark-nature`, then unit buildings | Design faction bases and buildings | The cores, each with three shields that break one at a time |
| `road` | Build robot-side environment art | The whole road, curbs, posts, bridge and neutral building plots |
| `land` | Build nature-side environment art | Meadow, trees, bushes and rocks, on both sides |
| `frontline` | Design battlefield concept art | One slim pair of banner posts at the front line, the river gorge and its cliffs, everything beyond 19 m, the overall layout, and taking the old ground out of the game |
| `light` | Design lighting presets | Light values and the shared world's colors, checked for colorblind players |

First playable, in this order: the shared world in place of the old ground, the front line marker, all units, the cores, the buildings. **Rough versions of all of them beat one finished piece.**

## Review: work like a professional

Required for every piece, lights and effects included, before anyone outside the team sees it.

**While making it**

1. **Gray first.** Get shape and light working with no color. Color cannot rescue a weak picture.
2. **One main light with one job:** show the form. Every other light must earn its place. Turn each off in turn, and if you do not miss it, delete it.
3. **One place for the eye to land.** Rank everything else below it. In a match the order is: units fighting, front line, cores, buildings, scenery, ground.
4. **Glow only for what matters in play:** cores, hearts, hits, spells.

**Tests. Attach the pictures, not just a yes.**

- **Gray test:** in the light-and-dark panel, can you find every unit? A lightness gap to the road below 15 fails, 25 is the target, and at least 70% of the outline should be clear.
- **Tiny test:** at thumbnail size, can you name the side and the job?
- **Removal test:** take out the piece's least useful part and compare. If it is as good or better, leave it out. Say what you removed.
- **Neighbor test:** in the shared scene, does it help the pieces around it, or compete with them?
- **In the game:** at normal play size, in the running game, once it can show your piece.

**Critique.** Ask the teammate below. They name the two weakest things and one thing to keep. Change the work, then record who reviewed it and what changed because of it, in `review.md` beside the piece and in the pull request.

| Work | Reviewed by |
|---|---|
| Robot units | The nature look lead |
| Nature units | The robot look lead |
| Building sets and effects sets | Their counterpart on the other side |
| Road and land | Each other's owner |
| Light, shaders, front line | Test battlefield readability |
| Animation | The owner of the model |

**Beginner habits to catch in ourselves, and the fix**

| Habit | Fix |
|---|---|
| Detail spread evenly everywhere | Clear two thirds of the surface, group what is left at the focus |
| Glow on everything | Keep one glow per piece |
| Many lights, flat result | Back to one light, make the shadow side truly darker |
| Everything the same brightness | Give ground, scenery and units their own range, with units the lightest or most vivid |
| Scenery prettier than the fight | Lower its contrast until the units win |
| Stacked simple shapes | Model the join: overlap, thickness, a bevel that catches light |
| Stiff, symmetrical pose | Shift the weight, turn the shoulders against the hips, lead with one side |
| Judging in a close-up | Look only at play size until it works |
| Stopping at the first decent result | Name its weakest part, fix that, then look again with the picture mirrored and tiny |

## Done means it is in the game

1. Try it in the shared scene, `tools/art/benchmark/benchmark.py`, next to everyone else's work.
2. The script prints OK for your side, the silhouette panel shows its job and which way it faces, and the review above is recorded.
3. Publish the source to `/mnt/project-files/benchmark/pieces/<slot>/piece.blend`, in one collection named like the slot.
4. Export the game version into your module, following `CONTRIBUTING.md`, and open a pull request with a screenshot of the running game.

```
pip install bpy==5.3.1 pillow        # Python 3.13
export BENCHMARK_PIECES=/mnt/project-files/benchmark/pieces
python benchmark.py look.png --role tank --scale 50
python benchmark.py look.png --role all            # every published unit together
python benchmark.py look.png --local nature-giant=/path/piece.blend --role giant
```

## Original only

Every design has its own name, shape and colors. If a unit, building or place reminds you of a particular existing game, change it.

## How we decide

Decide what is easy to change and say what you decided. Ask the thread your work touches first, then your look lead, then the art director. Drop or hand over work that does not help the game. The game director is asked only about big choices, with one picture and a recommendation.
