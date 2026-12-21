import type { VisualDef } from '@contracts';
import model from './robot-tank.glb?url';

/**
 * Keystone, the gate bearer. Model by "Model a polished robot character", motion by
 * "Animate robot unit movement and attacks". Export it with tools/art/robot-motion/export.py.
 */
export default { id: 'robot-tank', kind: 'unit', model } satisfies VisualDef;
