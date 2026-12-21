import type { VisualDef } from '@contracts';
import model from './field-cap-nature.glb?url';

/** The cap on the round half of a road post on land that nature holds. Built by tools/art/battlefield.py. */
export default { id: 'field-cap-nature', kind: 'prop', model, early: true } satisfies VisualDef;
