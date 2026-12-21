import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-giant-grove',
  kind: 'building',
  parts: [
    { shape: 'cylinder', size: [4.2, 1.4, 4.2], at: [0, 0.7, 0], color: '#5a4030' },
    { shape: 'sphere', size: [3.12, 3.12, 3.12], at: [0, 2.83, 0], color: '#4f9d4a' },
    { shape: 'sphere', size: [0.6, 0.6, 0.6], at: [0, 1.2, 2], color: '#c8f560', glow: 1 },
  ],
} satisfies VisualDef;
