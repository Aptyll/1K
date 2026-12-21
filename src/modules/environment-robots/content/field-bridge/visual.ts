import type { VisualDef } from '@contracts';
import model from './field-bridge.glb?url';

/** The arch under the road and the parapets on it. Built by tools/art/stone_road.py. */
export default { id: 'field-bridge', kind: 'prop', model, early: true } satisfies VisualDef;
