import { FIELD } from '@contracts';
import type { VisualDef } from '@contracts';

const length = FIELD.halfLength * 2;

/** Placeholder: ground for each side, with the lane on top. */
export default {
  id: 'field-ground',
  kind: 'prop',
  parts: [
    { shape: 'box', size: [length / 2, 2, 60], at: [-length / 4, -1.06, 0], color: '#8f9a78' },
    { shape: 'box', size: [length / 2, 2, 60], at: [length / 4, -1.06, 0], color: '#4a5f7a' },
    { shape: 'box', size: [length, 1, FIELD.laneHalfWidth * 2], at: [0, -0.5, 0], color: '#cbbd9f' },
  ],
} satisfies VisualDef;
