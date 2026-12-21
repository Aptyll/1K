import type { VisualDef } from '@contracts';
import model from './robot-yard.glb?url';

export default {
  id: 'robot-yard',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
