import { FIELD, LAND } from '@contracts';
import type { ShapePart, VisualDef } from '@contracts';

const gorge = (LAND.bridgeStrips / 2) * LAND.stripWidth;
const bank = FIELD.halfLength - gorge;

/** Plain land, the same on both banks, with the gorge left open between them. Placeholder until the meadow is in. */
const land = [-1, 1].map(
  (side): ShapePart => ({ shape: 'box', size: [bank, 2, 90], at: [side * (gorge + bank / 2), -1.06, 0], color: '#586539' }),
);

export default {
  id: 'field-ground',
  kind: 'prop',
  early: true,
  parts: land,
} satisfies VisualDef;
