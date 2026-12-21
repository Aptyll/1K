import type { VisualDef } from '@contracts';

/** A loose limb: a dark bar with a pale joint. */
export default {
  id: 'fx-robot-strut',
  kind: 'effect',
  parts: [
    { shape: 'box', size: [0.52, 0.12, 0.12], at: [0, 0, 0], color: '#23242f' },
    { shape: 'box', size: [0.18, 0.18, 0.18], at: [-0.2, 0, 0], color: '#eae7ef' },
  ],
} satisfies VisualDef;
