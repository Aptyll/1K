# Visual effects

Owner: Create robot combat effects

Short-lived effects, started by match events. Effect ids start with `fx-`.

| Part | Owner | What it is |
| --- | --- | --- |
| `player.ts`, `motion.ts`, `side.ts`, `stage.ts`, `index.ts` | Create robot combat effects | The shared base |
| `robots/`, `content/fx-robot-*` | Create robot combat effects | Effects that robots cause |
| `nature/`, `content/fx-nature-*` | Create nature combat effects | Effects that nature causes |

`index.ts` gives each match event to the side that caused it. An attack belongs to the attacker, including its impact.

## Writing an effect

An effect is `{ life, draw(age, paint) }`. It works out everything from its age and keeps no state between frames.

```ts
player.play({
  life: 0.2,
  draw: (age, { sprite }) => sprite({ shape: 'ring', position, size: [2 * age * 5, 2 * age * 5], color: [1, 0.4, 0], opacity: 1 - age * 5 }),
}, { priority: 'action' });
```

- `paint.sprite` draws a flat blended shape. `src/contracts/sprites.ts` lists the shapes.
- `paint.solid` draws a lit visual. It cannot fade, so shrink it away.
- To start something later, such as an impact when a projectile lands, use `player.after(delay, () => ...)`.
- Take random numbers from `player.random` before calling `play`, never inside `draw`.
- Multiply counts of small pieces by `player.detail()`, which falls in a crowd.

## Seeing effects

    npm run dev      then open ?fx=robots, ?fx=robots-death, ?fx=nature or ?fx=battle, with &seed=1 to skip the lobby and &speed=0.25 for slow motion

## Keeping fights readable

- The unit stays the clearest thing on screen. Ordinary hits are a spark of about 0.1 s and 0.5 m, so that
  the cannon, a death and the core's blast stand out. Ground marks are for heavy hits only, as outlines.
- Nothing lasts longer than about 1 s.
- Robots: straight lines, right angles, hard mechanical timing. Violet is working light (shots, shields), amber is hearts and power. Nature: curves, blossom pink, soft growth.
- The animation module draws bodies, also of units that died. An effect only adds light and loose parts.
- When a shield breaks, the rules destroy everything at once. `blastDelay` in `src/contracts/blast.ts` says how long to wait for the wave.
- A projectile lands within `LONGEST_FLIGHT`, because the rules apply its damage at once.
