import type { VisualDef } from '@contracts';
import model from './robot-tank.glb?url';

/** Keystone, the gate bearer. Source and review log: README.md in this folder. */
export default { id: 'robot-tank', kind: 'unit', model } satisfies VisualDef;
