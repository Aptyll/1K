import type { VisualDef } from '@contracts';
import model from './field-tree-medium.glb?url';

export default {
  id: 'field-tree-medium',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
