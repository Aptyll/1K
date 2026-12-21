import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-base',
  kind: 'building',
  parts: [
    { shape: 'cylinder', size: [8, 1, 8], at: [0, 0.5, 0], color: '#aab3bf' },
    { shape: 'box', size: [4.5, 5, 4.5], at: [0, 3.5, 0], color: '#e8ebef' },
    { shape: 'box', size: [2, 1.2, 0.3], at: [0, 4.4, 2.3], color: '#ff8a2a', glow: 1.5 },
    { shape: 'cylinder', size: [1, 4, 1], at: [0, 8, 0], color: '#3a4350' },
  ],
} satisfies VisualDef;
