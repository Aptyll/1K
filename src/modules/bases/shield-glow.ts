import type { Side, Vec3 } from '@contracts';

/**
 * The light of each side's heart at its strongest, as a multiplier. The colour matters more than the
 * strength, because the robots' pearl is almost white already. A core that cannot be hurt pulses harder.
 */
export const HEARTLIGHT: Record<Side, Vec3> = { robots: [1.3, 1.02, 0.7], nature: [1.75, 1.1, 1.5] };
const EVERY_SECONDS = 3.5;
const LASTS_SECONDS = 1.2;
/** A part of a cycle that spreads neighbouring plots far apart, so that they never glow together. */
const PLOT_STEP = 0.618;

/** The tint of a building that its core's shield protects: a slow breath of the heart's light, then a rest. */
export function shieldGlow(side: Side, time: number, plot: number): Vec3 {
  const seconds = ((time / EVERY_SECONDS + plot * PLOT_STEP) % 1) * EVERY_SECONDS;
  const amount = seconds < LASTS_SECONDS ? Math.sin((Math.PI * seconds) / LASTS_SECONDS) ** 2 : 0;
  const [r, g, b] = HEARTLIGHT[side];
  return [1 + (r - 1) * amount, 1 + (g - 1) * amount, 1 + (b - 1) * amount];
}
