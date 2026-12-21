import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-harvester',
  kind: 'building',
  parts: [
    { shape: 'cylinder', size: [4.4, 0.4, 4.4], at: [0, 0.2, 0], color: '#5a4030' },
    { shape: 'sphere', size: [1.2, 0.9, 1.2], at: [-1, 0.5, 0.6], color: '#c8f560', glow: 0.6 },
    { shape: 'sphere', size: [1.2, 0.9, 1.2], at: [1, 0.5, 0.6], color: '#c8f560', glow: 0.6 },
    { shape: 'sphere', size: [1.2, 0.9, 1.2], at: [0, 0.5, -1], color: '#c8f560', glow: 0.6 },
  ],
} satisfies VisualDef;
