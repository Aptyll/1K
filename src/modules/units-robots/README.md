# Robot units

Owner: threads "Model a polished robot character" (tank) and "Design robot units, luminous arcane style" (runner, shooter, giant), each for the content folders it creates

How robot units look. One folder per unit in `content/`, with ids that start with `robot-`. The first four are
`robot-tank`, `robot-runner`, `robot-shooter` and `robot-giant`. The art guide is `docs/art/GUIDE.md`.

| Unit | Look | Source |
| --- | --- | --- |
| `robot-runner` | Glint: a sprinter leaning into one wide crescent of light | `lod.py glint` |
| `robot-shooter` | Longlight: a heavy barrel on three legs | `lod.py longlight` |
| `robot-giant` | Meridian: huge pearl fists and crest on a warm gray body, with the heart on its back | `lod.py meridian` |

Sources and notes: `/mnt/project-files/robots-luminous-arcane/src/`.

`robot-runner.glb` is exported with its motion by [`tools/art/robot-motion/`](../../../tools/art/robot-motion/README.md),
so do not overwrite it with the static model.
