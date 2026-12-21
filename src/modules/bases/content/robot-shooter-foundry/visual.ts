import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-shooter-foundry',
  kind: 'building',
  parts: [
    { shape: 'box', size: [4.2, 1.8, 4], at: [0, 0.9, 0], color: '#c9d0d8' },
    { shape: 'cylinder', size: [0.5, 3, 0.5], at: [0, 3.3, 0], color: '#3a4350' },
    { shape: 'box', size: [1.6, 1.1, 0.2], at: [0, 0.55, 2.05], color: '#ff8a2a', glow: 1 },
  ],
} satisfies VisualDef;
