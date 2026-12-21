import type { LightingPreset } from '../preset';

/** The art guide's light: one warm sun over both sides, from high on the camera's left. */
export default {
  key: { elevation: 50, azimuth: 235, strength: 4.2, color: '#FFF1DC' },
  // The sun lights nature's faces but misses the robots', which look right. This gives them back their form.
  fill: { elevation: 25, azimuth: 320, strength: 1.4, color: '#DDE4F2' },
  rim: { elevation: 35, azimuth: 70, strength: 5, color: '#BFD4FF' },
  sky: { color: '#B4C2D6', strength: 0.6 },
  bounce: { color: '#8C8478', strength: 0.4 },
  exposure: 0,
  fog: { color: '#A9B7C6', density: 0 },
} satisfies LightingPreset;
