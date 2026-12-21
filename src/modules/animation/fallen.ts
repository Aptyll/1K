import { headingOf } from '@contracts';
import type { ClipName, DrawItem, UnitState } from '@contracts';

const REST_SECONDS = 1.2;
const SINK_SECONDS = 0.9;
const SINK_METRES = 1.6;
/** Used for models without a death clip, which tip over instead. */
const TIP_SECONDS = 0.45;
/** Enough for a big clash, and few enough not to bury the fight. */
const MOST = 40;

/** Units that have died: they fall, lie still for a moment, then sink into the ground. */
export class Fallen {
  #units: { unit: Readonly<UnitState>; age: number }[] = [];

  clear(): void {
    this.#units = [];
  }

  add(unit: Readonly<UnitState>): void {
    this.#units.push({ unit, age: 0 });
    if (this.#units.length > MOST) this.#units.shift();
  }

  /** Moves time on and returns what to draw. */
  update(dt: number, clipLength: (visual: string, clip: ClipName) => number | undefined): DrawItem[] {
    const items: DrawItem[] = [];
    this.#units = this.#units.filter((entry) => {
      const { unit } = entry;
      const clip = clipLength(unit.type, 'death');
      const fall = clip ?? TIP_SECONDS;
      const sink = Math.max(0, entry.age - fall - REST_SECONDS) / SINK_SECONDS;
      if (sink >= 1) return false;
      items.push({
        visual: unit.type,
        position: [unit.x, -SINK_METRES * sink * sink, unit.z],
        heading: headingOf(unit.dirX, unit.dirZ),
        // Gravity: slow to start, fast to land.
        pitch: clip === undefined ? -(Math.PI / 2) * Math.min(1, entry.age / TIP_SECONDS) ** 2 : 0,
        clip: { name: 'death', seconds: entry.age },
      });
      entry.age += dt;
      return true;
    });
    return items;
  }
}
