import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-shooter',
  kind: 'unit',
  parts: [
    { shape: 'cylinder', size: [0.3, 1, 0.3], at: [0, 0.5, 0], color: '#5a4030' },
    { shape: 'sphere', size: [0.8, 0.8, 0.8], at: [0, 1.3, 0], color: '#4f9d4a' },
    { shape: 'sphere', size: [0.4, 0.4, 0.4], at: [0, 1.4, 0.36], color: '#c8f560', glow: 2 },
  ],
} satisfies VisualDef;
