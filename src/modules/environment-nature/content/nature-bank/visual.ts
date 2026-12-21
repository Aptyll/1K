import type { VisualDef } from '@contracts';
import model from './nature-bank.glb?url';

export default {
  id: 'nature-bank',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
