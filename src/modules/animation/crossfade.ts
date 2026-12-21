import type { ClipMoment } from '@contracts';

const FADE_SECONDS = 0.15;

/** Blends each unit from the clip it leaves into the one it starts, so that poses never jump. */
export class Crossfades {
  readonly #units = new Map<number, { now: ClipMoment; from: ClipMoment | null; age: number }>();

  clear(): void {
    this.#units.clear();
  }

  /** The clip and moment a unit was last drawn in. */
  last(id: number): ClipMoment | undefined {
    return this.#units.get(id)?.now;
  }

  /** Forgets units that are gone. */
  keep(ids: ReadonlySet<number>): void {
    for (const id of this.#units.keys()) if (!ids.has(id)) this.#units.delete(id);
  }

  next(id: number, clip: ClipMoment, dt: number): (ClipMoment & { weight: number }) | undefined {
    const entry = this.#units.get(id);
    if (!entry) {
      this.#units.set(id, { now: clip, from: null, age: 0 });
      return undefined;
    }
    entry.age += dt;
    if (clip.name !== entry.now.name) {
      entry.from = entry.now;
      entry.age = 0;
    }
    entry.now = clip;
    if (!entry.from || entry.age >= FADE_SECONDS) {
      entry.from = null;
      return undefined;
    }
    const left = 1 - entry.age / FADE_SECONDS;
    return { ...entry.from, weight: left * left * (3 - 2 * left) };
  }
}
