import type { VisualDef } from '@contracts';
import model from './robot-shield-2.glb?url';

export default {
  id: 'robot-shield-2',
  kind: 'building',
  early: true,
  model,
} satisfies VisualDef;
