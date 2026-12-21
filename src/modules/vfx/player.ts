import type { DrawItem, Scene, Sprite, UnitView } from '@contracts';

/**
 * The shared base for effects.
 *
 * An effect is a function of its age. It keeps no state between frames, so it
 * looks the same at any frame rate and can be paused, slowed or repeated.
 */
export interface Effect {
  /** Seconds. An effect that does not know its end yet starts with Infinity and sets this later. */
  life: number;
  draw(age: number, paint: Paint): void;
}

/**
 * How much an effect matters when the screen is full:
 * - detail: decoration, dropped first
 * - action: normal attacks and hits
 * - event: things a player must notice, such as a death. Always shown.
 */
export type Priority = 'detail' | 'action' | 'event';

export interface Paint {
  sprite(sprite: Sprite): void;
  /** A solid, lit visual. It cannot fade, so shrink it away instead. */
  solid(item: DrawItem): void;
  /** Where a unit is now, or undefined once it is gone. */
  unit(id: number): UnitView | undefined;
}

export interface EffectPlayer {
  /** Starts an effect now. */
  play(effect: Effect, options?: { priority?: Priority }): void;
  /** Runs something later, such as the impact when a projectile lands. Never skipped, even by a long frame. */
  after(delay: number, act: () => void): void;
  /** Seconds played since the page opened. Goes on through `clear`. */
  now(): number;
  /** 1 when little is happening, falling to 0.35 in a crowd. Multiply counts of small pieces by it. */
  detail(): number;
  /** Seeded random number from `min` to `max`. Take these when an effect is made, not while it draws. */
  random(min?: number, max?: number): number;
  frame(dt: number, units: readonly UnitView[]): void;
  clear(): void;
}

/** Beyond these many running effects, new ones of that priority are not started. */
const LIMIT: Record<Priority, number> = { detail: 120, action: 320, event: Infinity };
/** Crowd sizes between which `detail()` falls. */
const [CALM, BUSY] = [24, 160];
const LEAST_DETAIL = 0.35;

export function createPlayer(scene: Scene, seed = 1): EffectPlayer {
  let playing: { effect: Effect; age: number }[] = [];
  let waiting: { act: () => void; left: number }[] = [];
  let state = seed;
  let time = 0;

  return {
    play(effect, { priority = 'action' } = {}) {
      if (playing.length < LIMIT[priority]) playing.push({ effect, age: 0 });
    },
    after: (delay, act) => void waiting.push({ act, left: delay }),
    now: () => time,
    detail() {
      const crowd = Math.min(1, Math.max(0, (playing.length - CALM) / (BUSY - CALM)));
      return 1 - crowd * (1 - LEAST_DETAIL);
    },
    random(min = 0, max = 1) {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return min + ((max - min) * ((t ^ (t >>> 14)) >>> 0)) / 4294967296;
    },
    frame(dt, units) {
      time += dt;
      const byId = new Map(units.map((unit) => [unit.state.id, unit]));
      const paint: Paint = {
        sprite: (sprite) => scene.drawSprite?.(sprite),
        solid: (item) => scene.draw(item),
        unit: (id) => byId.get(id),
      };
      const due = waiting.filter(({ left }) => left <= 0);
      waiting = waiting.filter(({ left }) => left > 0);
      for (const { act } of due) act();
      for (const entry of waiting) entry.left -= dt;
      playing = playing.filter(({ effect, age }) => age < effect.life);
      for (const entry of playing) {
        entry.effect.draw(entry.age, paint);
        entry.age += dt;
      }
    },
    clear() {
      playing = [];
      waiting = [];
    },
  };
}
