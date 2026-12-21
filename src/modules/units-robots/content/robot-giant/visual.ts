import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-giant',
  kind: 'unit',
  parts: [
    { shape: 'box', size: [2.6, 1.5, 1.8], at: [0, 3, 0], color: '#e8ebef' },
    { shape: 'box', size: [0.9, 0.3, 0.2], at: [0, 3.2, 0.95], color: '#ff8a2a', glow: 2 },
    { shape: 'cylinder', size: [0.6, 3.2, 0.6], at: [1.3, 3.5, 0.7], rotate: [1.57, 0, 0], color: '#3a4350' },
    { shape: 'box', size: [0.7, 2.3, 0.9], at: [-0.8, 1.15, 0], color: '#3a4350' },
    { shape: 'box', size: [0.7, 2.3, 0.9], at: [0.8, 1.15, 0], color: '#3a4350' },
  ],
} satisfies VisualDef;
