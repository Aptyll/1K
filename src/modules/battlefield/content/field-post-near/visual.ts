import type { VisualDef } from '@contracts';
import model from './field-post-near.glb?url';

/** Marks the front line at the near curb: robots' banner on the left, nature's on the right. Built by tools/art/battlefield.py. */
export default { id: 'field-post-near', kind: 'prop', model, early: true } satisfies VisualDef;
