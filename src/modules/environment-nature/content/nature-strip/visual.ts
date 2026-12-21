import type { VisualDef } from '@contracts';
import model from './nature-strip.glb?url';

export default {
  id: 'nature-strip',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
