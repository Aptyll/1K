import type { VisualDef } from '@contracts';
import model from './nature-bridge.glb?url';

export default {
  id: 'nature-bridge',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
