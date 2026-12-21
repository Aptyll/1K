import type { VisualDef } from '@contracts';
import model from './robot-apron.glb?url';

export default {
  id: 'robot-apron',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
