# Animation

Owner: thread "Animate robot unit movement and attacks"

Next: hit clips between blows, and motion for the robot shooter and giant.

Draws every unit in the match, and decides its pose from what it is doing. This is the only module that draws units.

| File | Owner | What it does |
| --- | --- | --- |
| `robots.ts` | this thread | Picks the clip and moment for a robot |
| `nature.ts` | "Animate nature unit movement and attacks" | The same for a nature unit |
| `memory.ts` | this thread | Distance walked, attack rhythm and last hit for each unit |
| `timing.ts` | this thread | Lines the blow up with the rules' `unit-attacked` event |
| `crossfade.ts` | this thread | Blends from one clip into the next |
| `fallen.ts` | this thread | Units that died: stand until a core blast reaches them, fall, lie, sink |
| `placeholder.ts` | this thread | Bob and lunge for units that are still plain shapes |

Walk clips play by distance, not time, so feet do not slide at any speed. Attack clips start their
wind-up early, so the blow lands on the tick the damage happens. The first blow of a fight winds
up during the short delay the rules give it (`windupSeconds`).

Robot clips are made in `tools/art/robot-motion/`.
