import type { VisualDef } from '@contracts';
import model from './nature-base.glb?url';

export default {
  id: 'nature-base',
  kind: 'building',
  early: true,
  model,
} satisfies VisualDef;
