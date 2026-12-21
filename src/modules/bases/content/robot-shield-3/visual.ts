import type { VisualDef } from '@contracts';
import model from './robot-shield-3.glb?url';

export default {
  id: 'robot-shield-3',
  kind: 'building',
  early: true,
  model,
} satisfies VisualDef;
