import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-runner',
  kind: 'unit',
  parts: [
    { shape: 'sphere', size: [0.45, 0.4, 0.8], at: [0, 0.45, 0], color: '#4f9d4a' },
    { shape: 'cone', size: [0.25, 0.5, 0.25], at: [0, 0.75, -0.25], rotate: [-0.6, 0, 0], color: '#c8f560', glow: 1 },
  ],
} satisfies VisualDef;
