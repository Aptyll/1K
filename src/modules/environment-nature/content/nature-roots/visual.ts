import type { VisualDef } from '@contracts';
import model from './nature-roots.glb?url';

export default {
  id: 'nature-roots',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
