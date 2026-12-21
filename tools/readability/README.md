# Readability test

Owner: thread "Test battlefield readability".

Can a player tell at a glance whose units are whose, what each one does, where it faces and where the border is? This
measures it in the running game's own renderer, camera, light and modules, with a match that stands still.

    npm run readability -- screenshots/readability
    npm run readability -- out --units robot-tank,nature-tank            # only these
    npm run readability -- out --model robot-tank=/path/to/new-tank.glb  # a model that is not in the game yet
    npm run readability -- out --near-blocks 3                           # plain 3 m blocks on the plots by the camera
    npm run readability -- out --crowd 100
    npm run readability -- out --image picture.png                       # the views of any picture, without checks
    npm run readability -- --self-test

It takes about a minute without a graphics card, and does not run in `npm run check`. `--model` also replaces any
other visual, such as `field-ground`.

| File | Shows |
| --- | --- |
| `report.txt` | Every number, and what it needs |
| `views.jpg` | A crowded fight: normal, light and dark only, blurred, three kinds of color blindness, thumbnails, outlines |
| `units.png` | Each unit at its real size in the game, its outline, and turned around |
| `game.png` | The fight at full size |
| `border.jpg` | The fight with the border on the left bank, on the bridge and on the right bank |

## The checks

| Check | Passes when |
| --- | --- |
| Units stand out | On both roads, a unit differs from the ground by 15 of 100 in lightness, and 70% of its edge is clear. The same measure as `tools/art/benchmark/benchmark.py`. |
| Sides differ | The average colors of any robot and any nature unit are 20 apart, with normal sight and each kind of color blindness |
| Roles differ | Within a side, outlines at equal height differ by 25%, or one unit is 1.5 times as tall |
| Facing shows | 45% of a unit looks different once it turns around |
| Border shows | In a crowded fight, what stands at the border shows at least as many pixels as the smallest unit, 20 apart in color from what is behind it, at three places along the road. Or the strongest color step along the empty road is at the border, 10 or more, and 1.5 times any other. |
| Lane is calm | Lightness varies by 6 at most within each half of the empty road |
| Nothing hides the fight | With every plot in use, 97% of the road shows, and at least 67% of a small unit at its near edge |
| A crowd reads | Of 80 units in a melee, 90% show at least 40% of themselves, have half their edge clear, and have their own side's color |

Color differences are CIE76, where about 2 is just visible side by side. The kinds of color blindness are full severity,
from Machado, Oliveira and Fernandes 2009.

## How far to trust it

The limits are judgements, not measurements of people. `controls.ts` holds eleven made-up battlefields: two readable ones and
one or more for each mistake. `--self-test` checks that every check catches its mistake and leaves the rest alone. Run it after
changing a limit, a check, the camera or the light.

It cannot see motion, effects, health bars or the HUD, and it does not know whether a unit looks good. Always look at
`views.jpg` too. A small miss on one number matters less than a unit that you lose in the crowd.
