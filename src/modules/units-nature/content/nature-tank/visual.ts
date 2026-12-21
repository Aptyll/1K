import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-tank',
  kind: 'unit',
  parts: [
    { shape: 'sphere', size: [1.8, 1.4, 2], at: [0, 0.95, -0.1], color: '#4f9d4a' },
    { shape: 'cone', size: [0.45, 1, 0.45], at: [-0.45, 1.2, 1], rotate: [1.1, 0, 0], color: '#e9dcb8' },
    { shape: 'cone', size: [0.45, 1, 0.45], at: [0.45, 1.2, 1], rotate: [1.1, 0, 0], color: '#e9dcb8' },
    { shape: 'sphere', size: [0.7, 0.6, 0.7], at: [0, 0.9, 0.9], color: '#5a4030' },
  ],
} satisfies VisualDef;
