import type { VisualDef } from '@contracts';
import model from './robot-tree.glb?url';

export default {
  id: 'robot-tree',
  kind: 'prop',
  model,
} satisfies VisualDef;
