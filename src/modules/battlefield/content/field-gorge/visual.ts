import type { VisualDef } from '@contracts';
import model from './field-gorge.glb?url';

/** The gorge under the bridge: a few big cliffs that sink into dark blue mist. Built by tools/art/battlefield.py. */
export default { id: 'field-gorge', kind: 'prop', model, early: true } satisfies VisualDef;
