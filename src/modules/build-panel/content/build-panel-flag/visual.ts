import type { VisualDef } from '@contracts';

/** Where new units gather. */
export default {
  id: 'build-panel-flag',
  kind: 'effect',
  parts: [
    { shape: 'cylinder', size: [0.14, 2.4, 0.14], at: [0, 1.2, 0], color: '#ffffff', glow: 0.6 },
    { shape: 'box', size: [1.1, 0.7, 0.08], at: [0.6, 2, 0], color: '#ffffff', glow: 0.8 },
    { shape: 'cylinder', size: [0.9, 0.06, 0.9], at: [0, 0.1, 0], color: '#ffffff', glow: 0.6 },
  ],
} satisfies VisualDef;
