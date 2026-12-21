import type { VisualDef } from '@contracts';

/** A loose piece of robot shell: pale outside, dark inside, with a painted edge. */
export default {
  id: 'fx-robot-panel',
  kind: 'effect',
  parts: [
    { shape: 'box', size: [0.5, 0.07, 0.34], at: [0, 0.03, 0], color: '#efe6d6' },
    { shape: 'box', size: [0.42, 0.07, 0.26], at: [0, -0.03, 0], color: '#2b303a' },
    { shape: 'box', size: [0.1, 0.08, 0.35], at: [0.15, 0.03, 0], color: '#d9601f' },
  ],
} satisfies VisualDef;
