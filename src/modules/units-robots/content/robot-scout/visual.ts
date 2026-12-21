import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-scout',
  kind: 'unit',
  parts: [
    { shape: 'box', size: [0.8, 0.7, 0.6], at: [0, 1, 0], color: '#e8ebef' },
    { shape: 'box', size: [0.45, 0.35, 0.4], at: [0, 1.55, 0.05], color: '#3a4350' },
    { shape: 'box', size: [0.32, 0.08, 0.06], at: [0, 1.58, 0.26], color: '#ff8a2a', glow: 2 },
    { shape: 'box', size: [0.2, 0.65, 0.25], at: [-0.24, 0.33, 0], color: '#3a4350' },
    { shape: 'box', size: [0.2, 0.65, 0.25], at: [0.24, 0.33, 0], color: '#3a4350' },
    { shape: 'cylinder', size: [0.16, 0.9, 0.16], at: [0.52, 1, 0.3], rotate: [Math.PI / 2, 0, 0], color: '#5b6675' },
  ],
} satisfies VisualDef;
