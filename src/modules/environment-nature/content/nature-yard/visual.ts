import type { VisualDef } from '@contracts';
import model from './nature-yard.glb?url';

export default {
  id: 'nature-yard',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
