import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-tree',
  kind: 'prop',
  parts: [
    { shape: 'cylinder', size: [0.6, 2, 0.6], at: [0, 1, 0], color: '#6b4a3a' },
    { shape: 'cone', size: [3, 3.6, 3], at: [0, 3.4, 0], color: '#7a3fb0' },
  ],
} satisfies VisualDef;
