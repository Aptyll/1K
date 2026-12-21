import type { VisualDef } from '@contracts';

/** The heavy cannon's shot, flying towards +Z. */
export default {
  id: 'fx-robot-shell',
  kind: 'effect',
  parts: [
    { shape: 'box', size: [0.3, 0.3, 0.5], at: [0, 0, 0], color: '#2b303a' },
    { shape: 'box', size: [0.34, 0.34, 0.12], at: [0, 0, 0.12], color: '#ffa12b', glow: 3 },
    { shape: 'box', size: [0.2, 0.2, 0.14], at: [0, 0, 0.3], color: '#efe6d6' },
  ],
} satisfies VisualDef;
