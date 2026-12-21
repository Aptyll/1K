# Working on 1K

About 30 threads work here at once. These rules let their work merge without conflicts.

## How we work

We are a team making one game, not a pile of tickets.

- **Own the game being better**, not getting your own piece in. Drop or change your work when something
  else serves the game more, and say so.
- **Decide what is easy to change later**, and say what you decided. Do not wait for approval on it.
- **Ask a teammate first, then a lead, and Noah last.** Ask Noah only what changes their goal or cannot be
  undone, with a recommendation and a picture where one helps.
- **Check your work in the running game**, next to everyone else's, not only on its own.
- **Say clearly when something is done**, what is still missing, and who needs to act next, if anyone.

Noah is the game director. [AGENTS.md](AGENTS.md) says who leads what, and what "done" means.

## The rules

1. **One branch and one pull request per thread.** Start from the latest `main` and keep the pull
   request small. Merge `main` into your branch before asking for a merge.
2. **Stay in your own folder**, `src/modules/<id>/`. Its README names the owner. If you need
   something from another module, ask its owner.
3. **Import only from your own folder and `@contracts`.** Never import another module.
4. **Run `npm run check` before you push.** The same check runs on every pull request, and a pull
   request that fails it does not merge.
5. **Original names and content only.** Nothing copied from another game.
6. **Standard strategy game controls.** This is Noah's fixed decision. See [Controls](#controls).

`npm run check` enforces rule 3, the owner lines, names, file sizes and texture sizes.

## Adding things

Nothing below needs a shared list. The app finds each file by its place in the folder tree.

**A model** goes in `content/<id>/visual.ts` in your module. Its id is the folder name.

```ts
import type { VisualDef } from '@contracts';
import model from './robot-scout.glb?url';

export default { id: 'robot-scout', kind: 'unit', model } satisfies VisualDef;
```

It then shows in `?view=gallery&only=robot-scout`. Before you have a model, give `parts` (coloured
boxes, spheres, cylinders and cones) in place of `model`. If several threads share a module, each
one owns the content folders it creates.

**A unit or building in a match** also needs rules with the same id, which the owner of
`src/modules/rules/` adds. Until then it only shows in the gallery.

**Behaviour** goes in `src/modules/<id>/index.ts`:

```ts
import type { GameModule } from '@contracts';

export default {
  id: 'weather',
  start: ({ scene }) => ({
    frame({ time, match, units, events }) {
      scene.draw({ visual: 'weather-cloud', position: [Math.sin(time) * 20, 15, 0] });
    },
  }),
} satisfies GameModule;
```

Put HTML in `game.overlay('<your id>')`. A new module is a new folder with a README and an owner line.

## Controls

The game controls like StarCraft 2, Warcraft 3, Age of Empires 4, League of Legends and Dota. Match what
those games do, and do not simplify, swap or reinvent it, even if another scheme seems better.

- **Left click** selects, and dragging draws a selection box.
- **Right click** gives the order that fits what is under the cursor.
- **Screen edges, arrow keys and middle mouse drag** move the camera, and the **wheel** zooms.
- **Letter keys** are for commands, so they never move the camera.
- **Escape** cancels what is in progress, or else opens the menu with the settings.

What there is to select and order depends on the game design. Where these games differ, follow
StarCraft 2. `src/modules/controls/` owns input, so no other module adds its own keys.

## Changing a shared interface

`src/contracts/`, `src/app/`, `tools/check-modules.mjs`, `package.json` and the settings files in the
root belong to the tech lead, the thread "Set up modular 1K game repo".

- Need an addition? Make it in your own pull request if it is small and optional, and name it at the
  top of the description.
- Need to change or remove something others use? Message the tech lead first. It lands as a separate
  pull request that updates every module it breaks, and the threads affected are told.
- The same goes for a new npm package, because everyone shares the lock file.

If `package-lock.json` conflicts, take the version from `main` and run `npm install`.

## Art direction

The thread "Direct art into one shared scene" owns the art guide: palette, shapes, camera, light and the
benchmark scene. It is [docs/art/GUIDE.md](docs/art/GUIDE.md). If it and the
conventions below ever disagree, tell the tech lead.

## World conventions

The exact values are in [`src/contracts/world.ts`](src/contracts/world.ts).

| | |
| --- | --- |
| Scale | 1 unit is 1 metre. Units are 1.35 m (runner), 2.1 m (shooter), 2.7 m (tank) or 5.4 m (giant) tall. A building is at most 5 m tall and 5.5 x 4 m on the ground. |
| Axes | +X is right, +Y is up, +Z is towards the camera. The ground is at Y = 0. |
| Sides | Robots start on the left (-X), nature on the right (+X). |
| Lane | 12 m wide, in 4 x 4 m tiles, with yards on both sides out to 19 m from the middle. |
| Facing | Models face +Z. In Blender that is -Y, the front view. The game turns them. |
| Origin | On the ground, in the middle of the feet. |
| Colours | `#rrggbb` in visuals. Lighting uses linear numbers. |
| Names | Lower case with hyphens. Ids start with `robot-`, `nature-`, `field-`, `fx-` or the module's id. |

## Models and textures

- **Format:** `.glb`, with normals, and without Draco compression.
- **Export:** `python tools/art/export_glb.py model.blend src/modules/<module>/content/<id>/<id>.glb --kind unit`.
  It simplifies, bakes, adds distance versions, checks the result and writes `visual.ts`. A Python script that builds a
  model can import `export` from that file. See [`tools/art/README.md`](tools/art/README.md).
- **Triangles:** at most about 3,000 for a runner, 5,000 for a shooter, 8,000 for a tank and 15,000 for a giant or a
  building. A match may show 300 units. These are starting guesses, not measurements. `npm run check` fails a model
  at 1.5 times its limit, which it takes from the height. All limits are in `tools/art/limits.json`.
- **Textures:** square powers of two, 1024 for a unit and at most 2048, packed inside the `.glb`.
- **Clips:** `idle`, `move`, `attack`, `hit`, `death`, `spawn`. Looping clips start and end on the same pose.
  They stay in place, because the game moves the unit. Clips use bones, with at most 4 per vertex, not shape keys.

Look at a clip with `?view=gallery&only=<id>&clip=attack`, and add `&at=0.5` to freeze it at that second.
[`src/modules/rendering/README.md`](src/modules/rendering/README.md) lists what a material and a skeleton can use.

## Speed budgets

People should be able to click and play at once, on an ordinary laptop.

| What | Budget | Checked |
| --- | --- | --- |
| Code, compressed | 0.4 MB | automatically |
| First load: code, page images and fonts, and early models | 5 MB | automatically |
| Whole game | 60 MB | automatically |
| Click to playable, on a 20 Mbit/s connection | 3 seconds | by hand, `?stats=1` |
| Frame rate at 1080p with 300 units, on integrated graphics | 60 a second | by hand, `?stats=1` |
| Script time per frame, of which rules at most 2 ms per tick | 6 ms | by hand, `?stats=1` |
| Memory for the whole tab | 500 MB | by hand, browser task manager |

These are targets that we chose, not measurements. 5 MB takes 2 seconds at 20 Mbit/s, which leaves 1 second
to start. No cloud session has a graphics card, so frame rate needs a real computer.

**Load late by default.** A model downloads while people play, and shows as a plain stand-in until it arrives.
Add `early: true` to a visual only if it is on screen in the first seconds: the ground, the bases and
the first units. After that, units and buildings come before effects. Add `galleryOnly: true` to a test piece that no match uses. A unit's `.glb` should be well under 1 MB, and a building's under 2 MB.

## Large files

- **In git:** the exported `.glb`, up to 5 MB, and any script that builds it.
- **Not in git:** `.blend`, `.psd`, `.exr`, video, concept art and renders. Keep them in the project's shared
  files under `/mnt/project-files/art-source/<module>/<id>/`, and link images in the pull request.
- A model that is built by a script needs no `.blend`. Commit the script to `tools/art/<id>.py`.
- Git keeps every version of a binary for ever, so commit a model when it is ready, not at each try.

The repository is public. Never commit a key, a password or private information.

## Seeing your work

    npm run dev
    npm run screenshot -- screenshots/scout.png "view=gallery&only=robot-scout"
    npm run screenshot -- screenshots/battle.png "seed=5&demo=60&stats=1"
    npm run readability

The last one measures whether units, sides, roles, facing and the border can be told apart in the game, and saves pictures of
a crowded fight in light and dark, color blindness and thumbnail views. See [its README](tools/readability/README.md).

`demo=60` shows two bots, one minute into a match. Every pull request gets that picture automatically, with
its size and speed, in the summary of its "preview" check. 
A number after the options is how many seconds to wait. The screenshot tool works in cloud sessions with no
graphics card, and fails if the page logs an error. Without `seed`, the game opens in the lobby. Gallery options: `only`, `heading` (degrees), `distance` (metres).
