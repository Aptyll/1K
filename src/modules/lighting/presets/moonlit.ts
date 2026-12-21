import type { LightingPreset } from '../preset';

/** Night that is never black: a silver moon, blue ground, and glows that carry. */
export default {
  key: { elevation: 42, azimuth: 252, strength: 3.5, color: '#DCE6FF' },
  fill: { elevation: 13, azimuth: 325, strength: 3.2, color: '#C6D0FF' },
  // On at night only. Without it, three of the ten test units lose their outline against the road.
  rim: { elevation: 25, azimuth: 70, strength: 9, color: '#B4CCFF' },
  sky: { color: '#7486C6', strength: 0.72 },
  bounce: { color: '#6A70A8', strength: 0.4 },
  exposure: 0,
  fog: { color: '#1B2450', density: 0 },
} satisfies LightingPreset;
