import type { LightingPreset } from '../preset';

/** Night that is never black: a silver moon, blue ground, and glows that carry. */
export default {
  key: { elevation: 37, azimuth: 250, strength: 4.2, color: '#DCE6FF' },
  fill: { elevation: 13, azimuth: 325, strength: 2.8, color: '#C6D0FF' },
  // Off, as by day. The pale robots and bright plants stand out from the stone road without it.
  rim: { elevation: 13, azimuth: 70, strength: 0, color: '#FFFFFF' },
  sky: { color: '#7C90BE', strength: 0.89 },
  bounce: { color: '#6A70A8', strength: 0.4 },
  exposure: 0,
  fog: { color: '#1B2450', density: 0 },
} satisfies LightingPreset;
