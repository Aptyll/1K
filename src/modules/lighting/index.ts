import type { GameModule, LightingState } from '@contracts';

/** Placeholder: a fixed late afternoon. */
const AFTERNOON: LightingState = {
  sunDirection: [-0.48, 0.8, 0.36],
  sunColor: [1.9, 1.7, 1.4],
  skyColor: [0.5, 0.6, 0.8],
  groundColor: [0.28, 0.24, 0.22],
  fogColor: [0.5, 0.62, 0.78],
  fogDensity: 0.0015,
};

export default { id: 'lighting', services: { lighting: () => ({ update: () => AFTERNOON }) } } satisfies GameModule;
