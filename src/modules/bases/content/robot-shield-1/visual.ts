import type { VisualDef } from '@contracts';
import model from './robot-shield-1.glb?url';

export default {
  id: 'robot-shield-1',
  kind: 'building',
  early: true,
  model,
} satisfies VisualDef;
