import type { VisualDef } from '@contracts';
import model from '../nature-sickleleaf/nature-sickleleaf.glb?url';

/** Shows the sickleleaf until the rules have a unit of that name. */
export default { id: 'nature-sprout', kind: 'unit', model, early: true } satisfies VisualDef;
