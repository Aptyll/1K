import type { VisualDef } from '@contracts';
import model from './rendering-check.glb?url';

/** Uses every material feature once. Built by tools/art/rendering-check.py. */
export default { id: 'rendering-check', kind: 'prop', model, galleryOnly: true } satisfies VisualDef;
