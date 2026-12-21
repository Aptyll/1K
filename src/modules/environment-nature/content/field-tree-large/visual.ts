import type { VisualDef } from '@contracts';
import model from './field-tree-large.glb?url';

export default {
  id: 'field-tree-large',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
