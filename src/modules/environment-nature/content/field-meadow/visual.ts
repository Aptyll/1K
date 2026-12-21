import type { VisualDef } from '@contracts';
import model from './field-meadow.glb?url';

export default {
  id: 'field-meadow',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
