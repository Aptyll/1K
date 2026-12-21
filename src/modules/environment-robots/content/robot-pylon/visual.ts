import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-pylon',
  kind: 'prop',
  parts: [
    { shape: 'cylinder', size: [0.8, 3.4, 0.8], at: [0, 1.7, 0], color: '#d5dae0' },
    { shape: 'cylinder', size: [1.2, 0.3, 1.2], at: [0, 3.4, 0], color: '#ff8a2a', glow: 0.8 },
  ],
} satisfies VisualDef;
