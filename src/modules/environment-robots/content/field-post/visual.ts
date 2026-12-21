import type { VisualDef } from '@contracts';
import model from './field-post.glb?url';

/** The halfstone: a boundary stone split in two, half cut and half grown. Built by tools/art/stone_road.py. */
export default { id: 'field-post', kind: 'prop', model, early: true } satisfies VisualDef;
