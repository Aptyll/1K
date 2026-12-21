import type { VisualDef } from '@contracts';

/** A chip of paving thrown up by a heavy shot. */
export default {
  id: 'fx-robot-rubble',
  kind: 'effect',
  parts: [{ shape: 'box', size: [0.28, 0.16, 0.22], at: [0, 0, 0], color: '#6b7380' }],
} satisfies VisualDef;
