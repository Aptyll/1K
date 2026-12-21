/** At its brightest. Weaker than the pulse of a core that cannot be hurt, which reaches 1.5. */
const PEAK = 1.25;
const EVERY_SECONDS = 3.5;
const LASTS_SECONDS = 1.2;
/** A part of a cycle that spreads neighbouring plots far apart, so that they never glow together. */
const PLOT_STEP = 0.618;

/** How bright a building stands while its core's shield protects it: a slow breath, then a rest at 1. */
export function shieldGlow(time: number, plot: number): number {
  const seconds = ((time / EVERY_SECONDS + plot * PLOT_STEP) % 1) * EVERY_SECONDS;
  return seconds < LASTS_SECONDS ? 1 + (PEAK - 1) * Math.sin((Math.PI * seconds) / LASTS_SECONDS) ** 2 : 1;
}
