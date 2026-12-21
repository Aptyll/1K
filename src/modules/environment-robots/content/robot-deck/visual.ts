import type { VisualDef } from '@contracts';
import model from './robot-deck.glb?url';

export default {
  id: 'robot-deck',
  kind: 'prop',
  model,
} satisfies VisualDef;
