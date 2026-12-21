import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-grove',
  kind: 'building',
  parts: [
    { shape: 'cylinder', size: [4, 0.6, 4], at: [0, 0.3, 0], color: '#4d3a2e' },
    { shape: 'cone', size: [3, 3.4, 3], at: [0, 2.2, 0], color: '#3f8a5a' },
    { shape: 'sphere', size: [0.8, 0.8, 0.8], at: [0, 1, 1.5], color: '#e06bff', glow: 1 },
  ],
} satisfies VisualDef;
