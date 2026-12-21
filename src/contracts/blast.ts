import type { MatchEvent } from './match';
import { FIELD, sideSign } from './world';
import type { Side } from './world';

/**
 * The picture of a core's blast. When a shield breaks, the rules destroy every attacker on that half
 * in one tick. On screen a wave runs out from the core, and each of them stands until it passes.
 */

/** Seconds: light gathers, then the wave runs out to the full radius. `from` is where it starts, in metres. */
export const BLAST = { gather: 0.25, wave: 0.75, from: 2 } as const;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/** How far the wave has run, `age` seconds after it set off. Fast, then settling. */
export const waveReach = (age: number, radius: number): number =>
  BLAST.from + (radius - BLAST.from) * (1 - (1 - clamp01(age / BLAST.wave)) ** 3);

/** Seconds after it set off that the wave passes a place this far from the core. */
export const waveArrives = (distance: number, radius: number): number =>
  BLAST.wave * (1 - Math.cbrt(1 - clamp01((distance - BLAST.from) / (radius - BLAST.from))));

/**
 * For a unit or building of `side` that these events destroyed: the seconds to keep it standing until
 * the wave reaches it. 0 if it fell in an ordinary fight.
 */
export function blastDelay(events: readonly MatchEvent[], side: Side, x: number, z: number): number {
  for (const event of events) {
    // Losing the last shield loses the core, and destroys nothing else.
    if (event.type !== 'shield-broken' || event.side === side || event.shieldsLeft === 0) continue;
    const coreX = sideSign(event.side) * FIELD.baseX;
    // The rules measure along the lane only.
    if (Math.abs(x - coreX) >= event.blastRadius) continue;
    return BLAST.gather + waveArrives(Math.hypot(x - coreX, z), event.blastRadius);
  }
  return 0;
}
