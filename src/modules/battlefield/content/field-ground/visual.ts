import { FIELD } from '@contracts';
import type { VisualDef } from '@contracts';

/** Placeholder: plain meadow, the same from end to end. The road covers the middle, so this lies just below its stones. */
export default {
  id: 'field-ground',
  kind: 'prop',
  early: true,
  parts: [{ shape: 'box', size: [FIELD.halfLength * 2 + 48, 2, 90], at: [0, -1.2, 0], color: '#586539' }],
} satisfies VisualDef;
