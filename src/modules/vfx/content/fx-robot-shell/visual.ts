import type { VisualDef } from '@contracts';

/** The heavy cannon's shot, flying towards +Z. */
export default {
  id: 'fx-robot-shell',
  kind: 'effect',
  parts: [
    { shape: 'box', size: [0.36, 0.36, 0.5], at: [0, 0, 0], color: '#eae7ef' },
    { shape: 'box', size: [0.24, 0.24, 0.2], at: [0, 0, 0.32], color: '#23242f' },
    { shape: 'box', size: [0.28, 0.28, 0.1], at: [0, 0, -0.28], color: '#8a78f0', glow: 4 },
  ],
} satisfies VisualDef;
