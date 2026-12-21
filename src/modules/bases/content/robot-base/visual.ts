import type { VisualDef } from '@contracts';
import model from './robot-base.glb?url';

export default {
  id: 'robot-base',
  kind: 'building',
  early: true,
  model,
} satisfies VisualDef;
