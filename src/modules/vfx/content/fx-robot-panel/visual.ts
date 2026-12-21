import type { VisualDef } from '@contracts';

/** A loose piece of robot shell: pale outside, dark inside, with a glowing seam. */
export default {
  id: 'fx-robot-panel',
  kind: 'effect',
  parts: [
    { shape: 'box', size: [0.5, 0.07, 0.34], at: [0, 0.03, 0], color: '#eae7ef' },
    { shape: 'box', size: [0.42, 0.07, 0.26], at: [0, -0.03, 0], color: '#23242f' },
    { shape: 'box', size: [0.1, 0.08, 0.35], at: [0.15, 0.03, 0], color: '#ffa12b', glow: 0.6 },
  ],
} satisfies VisualDef;
