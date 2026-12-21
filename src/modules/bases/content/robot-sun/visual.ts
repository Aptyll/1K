import type { VisualDef } from '@contracts';
import model from './robot-sun.glb?url';

export default {
  id: 'robot-sun',
  kind: 'building',
  early: true,
  model,
} satisfies VisualDef;
