import type { VisualDef } from '@contracts';
import { arc } from '../arc';

const PIECES = 6;
const STEP = (Math.PI * 2) / PIECES;

/** Under every robot: a ring of separate, square-ended pieces. */
export default {
  id: 'controls-side-robots',
  kind: 'effect',
  parts: Array.from({ length: PIECES }, (_, i) =>
    arc({ radius: 1, width: 0.09, top: 0.085, color: '#cfcbd8', glow: 0, segments: 4, from: (i + 0.14) * STEP, sweep: STEP * 0.72 }),
  ).flat(),
} satisfies VisualDef;
