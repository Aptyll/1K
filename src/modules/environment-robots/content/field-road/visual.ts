import type { VisualDef } from '@contracts';
import model from './field-road.glb?url';

/** 42 m of the stone road with its curbs and posts, from x = 0 to 42. Built by tools/art/stone_road.py. */
export default { id: 'field-road', kind: 'prop', model, early: true } satisfies VisualDef;
