import type { VisualDef } from '@contracts';
import model from './field-post-far.glb?url';

/** Marks the front line at the far curb: robots' banner on the left, nature's on the right. Built by tools/art/battlefield.py. */
export default { id: 'field-post-far', kind: 'prop', model, early: true } satisfies VisualDef;
