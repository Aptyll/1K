import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-tank',
  kind: 'unit',
  parts: [
    { shape: 'box', size: [1.7, 1.3, 0.7], at: [0, 1, 0.25], color: '#e8ebef' },
    { shape: 'box', size: [1.2, 0.9, 0.7], at: [0, 1.1, -0.35], color: '#3a4350' },
    { shape: 'box', size: [0.9, 0.12, 0.1], at: [0, 1.3, 0.62], color: '#ff8a2a', glow: 2 },
    { shape: 'box', size: [0.4, 0.5, 0.6], at: [-0.5, 0.25, 0], color: '#3a4350' },
    { shape: 'box', size: [0.4, 0.5, 0.6], at: [0.5, 0.25, 0], color: '#3a4350' },
  ],
} satisfies VisualDef;
