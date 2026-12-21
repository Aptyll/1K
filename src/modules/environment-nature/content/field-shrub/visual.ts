import type { VisualDef } from '@contracts';
import model from './field-shrub.glb?url';

export default {
  id: 'field-shrub',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
