import type { LightingPreset } from '../preset';

/** The default: late morning, one warm sun over both sides. */
export default {
  // Nearly behind the camera, so that both sides' faces catch it and shadows fall behind the units.
  key: { elevation: 42, azimuth: 252, strength: 4.7, color: '#FFEBCB' },
  // Gives the robots back their form, because they look away from the sun. Low, so that it skips the road.
  fill: { elevation: 13, azimuth: 325, strength: 1.8, color: '#D3E2FF' },
  // Off. In daylight it moved unit outlines by about 1% and lit the seams between road tiles.
  rim: { elevation: 13, azimuth: 70, strength: 0, color: '#FFFFFF' },
  sky: { color: '#B4C2DC', strength: 0.8 },
  bounce: { color: '#9A8A74', strength: 0.35 },
  exposure: 0,
  fog: { color: '#9FB9DC', density: 0 },
} satisfies LightingPreset;
