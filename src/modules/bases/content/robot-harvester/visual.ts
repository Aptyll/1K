import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'robot-harvester',
  kind: 'building',
  parts: [
    { shape: 'box', size: [4.6, 0.2, 1.6], at: [0, 0.7, -1], rotate: [-0.3, 0, 0], color: '#2b4a7a' },
    { shape: 'box', size: [4.6, 0.2, 1.6], at: [0, 0.7, 1], rotate: [-0.3, 0, 0], color: '#2b4a7a' },
    { shape: 'box', size: [4.4, 0.3, 0.3], at: [0, 0.3, 0], color: '#ff8a2a', glow: 1 },
  ],
} satisfies VisualDef;
