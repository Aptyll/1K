import type { VisualDef } from '@contracts';
import model from './field-cap-robots.glb?url';

/** The cap on the square half of a road post on land that robots hold. Built by tools/art/battlefield.py. */
export default { id: 'field-cap-robots', kind: 'prop', model, early: true } satisfies VisualDef;
