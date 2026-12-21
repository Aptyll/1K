import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-foundry',
  kind: 'building',
  parts: [
    { shape: 'box', size: [4, 2, 3.4], at: [0, 1, 0], color: '#c9d0d8' },
    { shape: 'box', size: [1.6, 1.3, 0.2], at: [0, 0.65, 1.75], color: '#ff8a2a', glow: 1 },
    { shape: 'cylinder', size: [0.8, 2.4, 0.8], at: [1.2, 2.8, -0.6], color: '#3a4350' },
  ],
} satisfies VisualDef;
