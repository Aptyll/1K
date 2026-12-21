import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-sprout',
  kind: 'unit',
  parts: [
    { shape: 'sphere', size: [0.9, 1, 0.9], at: [0, 0.55, 0], color: '#5f9a4a' },
    { shape: 'cone', size: [1.5, 0.7, 1.5], at: [0, 1.35, 0], color: '#a24fd0' },
    { shape: 'sphere', size: [0.14, 0.18, 0.1], at: [-0.18, 0.75, 0.4], color: '#7dfcff', glow: 2 },
    { shape: 'sphere', size: [0.14, 0.18, 0.1], at: [0.18, 0.75, 0.4], color: '#7dfcff', glow: 2 },
  ],
} satisfies VisualDef;
