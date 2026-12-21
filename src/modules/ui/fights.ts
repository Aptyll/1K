import { TICKS_PER_SECOND } from '@contracts';
import type { MatchEvent, MatchState, Side } from '@contracts';

/** How long after the last blow a fight still counts, in seconds. The slowest unit strikes every 1.8. */
const FIGHT_TIME = 2.5;

export interface Point {
  x: number;
  z: number;
}

/** Remembers where one side has just been fighting. Create a new one for each match. */
export class Fights {
  private recent: (Point & { tick: number })[] = [];

  read({ tick, units }: Pick<MatchState, 'tick' | 'units'>, events: readonly MatchEvent[], side: Side): readonly Point[] {
    this.recent = this.recent.filter((point) => tick - point.tick < FIGHT_TIME * TICKS_PER_SECOND);
    const attacks = events.filter((event) => event.type === 'unit-attacked');
    if (attacks.length) {
      const sideOf = new Map(units.map((unit) => [unit.id, unit.side]));
      for (const { unitId, toX, toZ, fromX, fromZ } of attacks) {
        const attacker = sideOf.get(unitId);
        // It died in the same tick. The next blow will count instead.
        if (!attacker) continue;
        // Every blow is between the two sides, so this side is at one end of it.
        const own = attacker === side;
        this.recent.push({ x: own ? fromX : toX, z: own ? fromZ : toZ, tick });
      }
    }
    return this.recent;
  }
}

/** Which way a point lies outside the camera's view, or null if it is in view. `corners` are from `cameraCorners`. */
export function offScreen({ x, z }: Point, corners: readonly Point[]): 'left' | 'right' | null {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners as [Point, Point, Point, Point];
  const down = Math.min(1, Math.max(0, (z - topLeft.z) / (bottomLeft.z - topLeft.z)));
  if (x < topLeft.x + (bottomLeft.x - topLeft.x) * down) return 'left';
  if (x > topRight.x + (bottomRight.x - topRight.x) * down) return 'right';
  return null;
}

/** The fight to point at: the one nearest the border, unless that one or any other is already in view. */
export function hiddenFight(
  fights: readonly Point[],
  corners: readonly Point[],
  frontX: number,
): (Point & { to: 'left' | 'right' }) | null {
  let nearest: (Point & { to: 'left' | 'right' }) | null = null;
  for (const { x, z } of fights) {
    const to = offScreen({ x, z }, corners);
    if (!to) return null;
    if (!nearest || Math.abs(x - frontX) < Math.abs(nearest.x - frontX)) nearest = { x, z, to };
  }
  return nearest;
}
