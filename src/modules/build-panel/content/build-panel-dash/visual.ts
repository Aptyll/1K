import type { VisualDef } from '@contracts';

/** One dash of a line on the ground, along Z. */
export default {
  id: 'build-panel-dash',
  kind: 'effect',
  parts: [{ shape: 'box', size: [0.2, 0.04, 0.6], at: [0, 0.12, 0], color: '#ffffff', glow: 1 }],
} satisfies VisualDef;
