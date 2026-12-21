import type { VisualDef } from '@contracts';
import { arc } from '../arc';

/** Marks a selection, an order or a plot. White takes the tint, and the dark edges keep it apart from any ground. */
export default {
  id: 'controls-ring',
  kind: 'effect',
  parts: [
    ...arc({ radius: 1, width: 0.27, top: 0.09, color: '#0b0d11', segments: 40 }),
    ...arc({ radius: 1, width: 0.15, top: 0.1, color: '#ffffff', glow: 1, segments: 40 }),
  ],
} satisfies VisualDef;
