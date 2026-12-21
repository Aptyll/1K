import type { VisualDef } from '@contracts';
import model from './nature-curb.glb?url';

export default {
  id: 'nature-curb',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
