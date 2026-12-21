# Art guide

Working rules for everyone who makes something you can see. Status: the art director's working direction, open to change. Where it and the game director disagree, the game director wins.

## The world

**The lane is a bridge over a river gorge. Machines build it from the west. The living forest grows it from the east. The border is where slab meets root.** It is a few decades ahead, bright and adventurous. No horror, clockwork, steampunk, gnomes or glowing mushrooms.

Test every piece against one idea: robots are **assembled**, nature is **grown**.

## The look

Smooth, confident shapes with a soft sheen, large calm surfaces and a little light where it matters. The two pieces that set the bar:

- **Robots:** the pearl robots, `/mnt/project-files/robots-luminous-arcane/lineup-first-look.png`. Separate pearl shells held together by a warm glowing heart. A bigger heart means a stronger unit.
- **Nature:** the living ram, `/mnt/project-files/plants-sleek/living-ram-shared-scene.png`. Overlapping leaves and petals over muscle and root.

| | Robots (left) | Nature (right) |
|---|---|---|
| Shapes | Clean arcs and shells with visible gaps, symmetrical | Continuous curves, overlapping leaves, slightly uneven |
| Stance | Upright, balanced, held up | Low, long, weight forward |
| Main color, 60% | Pearl `#EAE7EF` | Jade `#3FA35F` |
| Second, 25% | Graphite `#23242F` | Plum wood `#4A2A3C` |
| Accent, 10% | Orange paint `#D9601F`, mostly on buildings | Yellow-green tips `#CBE06A` |
| Light, 5% | Amber heart `#FFA12B`, violet working light `#8A78F0` | Blossom pink `#FF4FA8` |
| Ground | Pale concrete, cool slate road `#4B535E` | Rock and moss, mossy road `#454F42` |

Nature is never mostly white or cream, because the robots are. Nature never glows violet. Nobody glows cyan.

## It runs in a browser

People click and play at once, on an ordinary laptop, with up to 300 units on screen.

- Get quality from shape, shared materials and light, not from textures or triangle counts.
- Use a few flat materials with a base color, roughness and glow. The game shows those today. Blender-only shader tricks do not survive export.
- Color changes within a part go in vertex colors where the renderer supports them, not in a texture.
- Triangles, at most: runner 3,000, shooter 5,000, tank 8,000, giant or building 15,000. The tech lead owns the size and speed budgets in `CONTRIBUTING.md`, and those win.
- Dense sculpts are fine as sources. The game version is what counts as done.

## What the camera taught us

- Units cross the screen **sideways**, seen from above. A flat shield, face or chest emblem that points forward becomes a sliver. Put the signature on the **top and flank**.
- The top of each unit needs its own readable shape and its lightest color. All-dark legs vanish on the road.
- A tank is about 150 pixels tall on a 1080p screen, and a runner about 75. Anything thinner than 0.08 m disappears.
- Big, medium and small shapes at about 70 / 25 / 5. Leave at least half of each unit calm, with one focal point.
- The road is the calmest thing on screen: low contrast, low saturation, no glow.

## Sizes and camera

Exact values are in `src/contracts/world.ts`, which wins.

- **Lane:** 12 m wide in 4 x 4 m tiles, 1 m curbs, yards out to 19 m. The border starts at X = 0.
- **Strips:** land changes sides in strips 7 m long. Each has two building plots on the far side of the lane and one low plot on the camera side.
- **Heights:** runner 1.35 m, shooter 2.1, tank 2.7, giant 5.4. Long creatures stay under 4.2 m. Buildings: 5 m tall at most, 5.5 x 4 m on the ground.
- **Camera side of the lane:** nothing taller than 1.2 m, harvesters included, or it hides the fight.
- **Facing:** model facing -Y in Blender, origin on the ground between the feet.
- **Camera:** 48 degrees down, long lens, 40 m of lane across. **Light:** one sun from the camera's upper left, soft cool rim, Khronos PBR Neutral color.

## Who makes what

One owner per piece. Owners ask each other for help, hand work over freely, and say so here through the art director.

| Slot | Owner | Piece |
|---|---|---|
| `robot-runner`, `robot-shooter` | Design robot units, luminous arcane style (**robot look lead**) | Glint, Longlight |
| `robot-tank` | Model a polished robot character | The gate bearer, in the pearl look |
| `robot-giant` | Design robot units, heroic sculpted style | Meridian |
| `nature-tank`, `nature-runner` | Design plant units, sleek modern style (**nature look lead**) | The living ram, the blade runner |
| `nature-giant` | Model a polished nature character | Huge melee sweep |
| `nature-shooter` | Design plant units, luminous arcane style | Lobs a burst that hits an area |
| Robot buildings | Design robot units, sleek modern style | One per robot unit, plus a low harvester |
| Nature buildings | Design plant units, heroic sculpted style | One per nature unit, plus a low harvester |
| `landmark-robot`, `landmark-nature` | Design faction bases and buildings | The cores, each with three shields that break one at a time |
| `lane-robot`, `lane-nature` | The two environment threads | Road and yards on their half |
| `backdrop` | Design battlefield concept art | Gorge, landmarks and layout |
| `frontline` | Create arcade game concept art | The border, and which side owns each strip |
| `light` | Explore color, lighting and mood | Light values, checked for colorblind players |

First playable, in this order: the border and strip ownership, one unit per side, all four roles told apart by silhouette, the cores, the buildings. **Rough versions of all of them beat one finished piece.**

## Review: work like a professional

Required for every piece, lights and effects included, before anyone outside the team sees it.

**While making it**

1. **Gray first.** Get shape and light working with no color. Color cannot rescue a weak picture.
2. **One main light with one job:** show the form. Every other light must earn its place. Turn each off in turn, and if you do not miss it, delete it.
3. **One place for the eye to land.** Rank everything else below it. In a match the order is: units fighting, border, cores, buildings, scenery, ground.
4. **Glow only for what matters in play:** cores, hearts, hits, spells.

**Tests. Attach the pictures, not just a yes.**

- **Gray test:** in the light-and-dark panel, can you find every unit?
- **Tiny test:** at thumbnail size, can you name the side and the job?
- **Removal test:** take out the piece's least useful part and compare. If it is as good or better, leave it out. Say what you removed.
- **Neighbor test:** in the shared scene, does it help the pieces around it, or compete with them?
- **In the game:** at normal play size, in the running game, once it can show your piece.

**Critique.** Ask the teammate below. They name the two weakest things and one thing to keep. Change the work, then record who reviewed it and what changed because of it, in `review.md` beside the piece and in the pull request.

| Work | Reviewed by |
|---|---|
| Robot units | The nature look lead |
| Nature units | The robot look lead |
| Each environment, building set or effects set | Its counterpart on the other side |
| Light, shaders, front line, backdrop | Test battlefield readability |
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
