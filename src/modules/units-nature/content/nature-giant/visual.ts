import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'nature-giant',
  kind: 'unit',
  parts: [
    { shape: 'cylinder', size: [1.5, 2.4, 1.3], at: [0, 2.2, 0], color: '#5a4030' },
    { shape: 'sphere', size: [2.8, 1.5, 2.4], at: [0, 3.7, -0.2], color: '#4f9d4a' },
    { shape: 'cylinder', size: [0.6, 2.4, 0.6], at: [-1.2, 2, 0.6], rotate: [0.5, 0, 0], color: '#5a4030' },
    { shape: 'cylinder', size: [0.6, 2.4, 0.6], at: [1.2, 2, 0.6], rotate: [0.5, 0, 0], color: '#5a4030' },
    { shape: 'sphere', size: [0.3, 0.3, 0.3], at: [-0.3, 2.8, 0.66], color: '#c8f560', glow: 2 },
    { shape: 'sphere', size: [0.3, 0.3, 0.3], at: [0.3, 2.8, 0.66], color: '#c8f560', glow: 2 },
  ],
} satisfies VisualDef;
