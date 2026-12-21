import type { Frame, UnitView } from '@contracts';

/** What the animation needs to know about a unit's past. */
export interface UnitMemory {
  /** Seconds since it appeared. */
  age: number;
  /** Metres walked since it appeared. */
  distance: number;
  /** Seconds since it started doing what it does now: standing, moving or attacking. */
  sinceAction: number;
  /** Seconds since its last attack landed. Infinity before the first. */
  sinceAttack: number;
  /** Seconds between its attacks, measured from the last two. */
  attackInterval: number;
  /** Seconds since it was last hurt. Infinity before the first time. */
  sinceHit: number;
  /** A steady number from 0 to 1, so that a crowd does not move in step. */
  seed: number;
}

interface Entry extends UnitMemory {
  x: number;
  z: number;
  hp: number;
  action: string;
}

const FIRST_INTERVAL = 1.2;
/** A longer gap than this means the unit stopped attacking in between. */
const LONGEST_INTERVAL = 4;

/** Follows every unit from frame to frame. */
export class Memories {
  readonly #units = new Map<number, Entry>();

  clear(): void {
    this.#units.clear();
  }

  update({ dt, units, events }: Pick<Frame, 'dt' | 'units' | 'events'>): void {
    const alive = new Set<number>();
    for (const unit of units) {
      alive.add(unit.state.id);
      this.#follow(unit, dt);
    }
    for (const id of this.#units.keys()) if (!alive.has(id)) this.#units.delete(id);
    for (const event of events) {
      if (event.type !== 'unit-attacked') continue;
      const entry = this.#units.get(event.unitId);
      if (!entry) continue;
      if (entry.sinceAttack > 0 && entry.sinceAttack < LONGEST_INTERVAL) entry.attackInterval = entry.sinceAttack;
      entry.sinceAttack = 0;
    }
  }

  of(unit: UnitView): Readonly<UnitMemory> {
    return this.#units.get(unit.state.id) ?? this.#follow(unit, 0);
  }

  #follow({ state, x, z }: UnitView, dt: number): Entry {
    let entry = this.#units.get(state.id);
    if (!entry) {
      entry = {
        age: 0,
        distance: 0,
        sinceAction: 0,
        sinceAttack: Infinity,
        attackInterval: FIRST_INTERVAL,
        sinceHit: Infinity,
        seed: (state.id * 0.618034) % 1,
        x,
        z,
        hp: state.hp,
        action: state.action,
      };
      this.#units.set(state.id, entry);
    }
    entry.distance += Math.hypot(x - entry.x, z - entry.z);
    entry.age += dt;
    entry.sinceAction = state.action === entry.action ? entry.sinceAction + dt : 0;
    entry.sinceAttack += dt;
    entry.sinceHit = state.hp < entry.hp ? 0 : entry.sinceHit + dt;
    entry.x = x;
    entry.z = z;
    entry.hp = state.hp;
    entry.action = state.action;
    return entry;
  }
}
