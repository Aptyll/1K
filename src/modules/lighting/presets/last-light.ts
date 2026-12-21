import type { LightingPreset } from '../preset';

/** A low sun just before dusk. Shadows run long and turn violet, and units catch the gold. */
export default {
  key: { elevation: 30, azimuth: 222, strength: 7.4, color: '#FFCC8E' },
  // Stronger than by day, because the low sun leaves more of each robot in shadow.
  fill: { elevation: 12, azimuth: 325, strength: 2.6, color: '#DCC0CC' },
  // Off, as by day: it did not help.
  rim: { elevation: 13, azimuth: 70, strength: 0, color: '#FFFFFF' },
  sky: { color: '#9A9CCB', strength: 0.9 },
  bounce: { color: '#C08A62', strength: 0.4 },
  exposure: 0.05,
  fog: { color: '#7A6C97', density: 0 },
} satisfies LightingPreset;
