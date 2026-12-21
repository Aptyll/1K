import type { VisualDef } from '@contracts';
import model from './robot-road.glb?url';

export default {
  id: 'robot-road',
  kind: 'prop',
  early: true,
  model,
} satisfies VisualDef;
