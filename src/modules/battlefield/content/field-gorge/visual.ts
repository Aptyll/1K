import type { VisualDef } from '@contracts';
import model from './field-gorge.glb?url';

/** The river and the cliffs on both banks. Built by tools/art/battlefield.py. */
export default { id: 'field-gorge', kind: 'prop', model, early: true } satisfies VisualDef;
