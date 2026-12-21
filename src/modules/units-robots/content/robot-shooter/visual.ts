import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-shooter',
  kind: 'unit',
  parts: [
    { shape: 'box', size: [0.6, 0.8, 0.5], at: [0, 1.1, 0], color: '#e8ebef' },
    { shape: 'cylinder', size: [0.18, 1.5, 0.18], at: [0.36, 1.35, 0.4], rotate: [1.57, 0, 0], color: '#3a4350' },
    { shape: 'sphere', size: [0.32, 0.32, 0.32], at: [0.36, 1.35, 1.2], color: '#ff8a2a', glow: 2 },
    { shape: 'box', size: [0.5, 0.7, 0.3], at: [0, 0.35, 0], color: '#3a4350' },
  ],
} satisfies VisualDef;
