import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-base',
  kind: 'building',
  parts: [
    { shape: 'cylinder', size: [2.6, 6, 2.6], at: [0, 3, 0], color: '#6b4a3a' },
    { shape: 'sphere', size: [8, 5, 8], at: [0, 7.5, 0], color: '#6a45b8' },
    { shape: 'sphere', size: [1.4, 1.4, 0.8], at: [0, 3.4, 1.2], color: '#7dfcff', glow: 1.5 },
  ],
} satisfies VisualDef;
