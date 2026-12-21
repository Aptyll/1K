import type { VisualDef } from '@contracts';
import model from './nature-moss.glb?url';

export default {
  id: 'nature-moss',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
