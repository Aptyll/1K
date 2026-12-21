import { FIELD } from '@contracts';
import type { VisualDef } from '@contracts';

/** A thin inlay across the road between the two banners, so that they read as one border and not as two flags. */
export default {
  id: 'field-line',
  kind: 'prop',
  early: true,
  parts: [{ shape: 'box', size: [0.16, 0.05, FIELD.laneHalfWidth * 2], at: [0, -0.01, 0], color: '#8f897f' }],
} satisfies VisualDef;
