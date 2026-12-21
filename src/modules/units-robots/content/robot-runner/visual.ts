import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-runner',
  kind: 'unit',
  parts: [
    { shape: 'box', size: [0.5, 0.45, 0.7], at: [0, 0.6, 0], color: '#e8ebef' },
    { shape: 'cylinder', size: [0.6, 0.14, 0.6], at: [0, 0.3, 0], rotate: [0, 0, 1.57], color: '#3a4350' },
    { shape: 'box', size: [0.3, 0.1, 0.08], at: [0, 0.68, 0.36], color: '#ff8a2a', glow: 2 },
  ],
} satisfies VisualDef;
