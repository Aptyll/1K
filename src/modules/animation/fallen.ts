import { headingOf } from '@contracts';
import type { ClipMoment, ClipName, DrawItem, UnitState } from '@contracts';

const REST_SECONDS = 1.2;
const SINK_SECONDS = 0.9;
const SINK_METRES = 1.6;
/** Used for models without a death clip, which tip over instead. */
const TIP_SECONDS = 0.45;
/** Bodies that may lie still at once. Beyond it the oldest sink early, so they never bury the fight. */
const MOST = 40;

interface Body {
  unit: Readonly<UnitState>;
  /** Seconds since it began to fall. Negative while it still stands. */
  age: number;
  /** Seconds since it began to sink. */
  sunk: number;
  /** The pose it stands in until it falls. */
  pose: ClipMoment;
}

/** Units that have died: they fall, lie still for a moment, then sink into the ground. */
export class Fallen {
  #units: Body[] = [];

  clear(): void {
    this.#units = [];
  }

  /** `wait` keeps it standing first, in `pose`, for the seconds until a core's blast reaches it. */
  add(unit: Readonly<UnitState>, wait = 0, pose: ClipMoment = { name: 'idle', seconds: 0 }): void {
    this.#units.push({ unit, age: -wait, sunk: 0, pose });
  }

  /** Moves time on and returns what to draw. */
  update(dt: number, clipLength: (visual: string, clip: ClipName) => number | undefined): DrawItem[] {
    const fallSeconds = ({ unit }: Body): number => clipLength(unit.type, 'death') ?? TIP_SECONDS;
    let tooMany = this.#units.filter((body) => body.age >= fallSeconds(body) && body.sunk === 0).length - MOST;
    const items: DrawItem[] = [];
    this.#units = this.#units.filter((body) => {
      const { unit, age, sunk } = body;
      if (sunk >= SINK_SECONDS) return false;
      const standing = age < 0;
      const tips = !standing && clipLength(unit.type, 'death') === undefined;
      items.push({
        visual: unit.type,
        position: [unit.x, -SINK_METRES * (sunk / SINK_SECONDS) ** 2, unit.z],
        heading: headingOf(unit.dirX, unit.dirZ),
        // Gravity: slow to start, fast to land.
        pitch: tips ? -(Math.PI / 2) * Math.min(1, age / TIP_SECONDS) ** 2 : 0,
        clip: standing ? body.pose : { name: 'death', seconds: age },
      });
      const lying = age - fallSeconds(body);
      if (sunk > 0 || lying >= REST_SECONDS || (lying >= 0 && tooMany-- > 0)) body.sunk += dt;
      body.age += dt;
      return true;
    });
    return items;
  }
}
