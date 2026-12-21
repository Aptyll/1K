import type { ShapePart, VisualDef } from '@contracts';
import { arc } from '../arc';

const LEAVES = 6;

/** Two flat cones, base to base, make a leaf with a short stem end and a long tip. */
const parts = Array.from({ length: LEAVES }, (_, i): ShapePart[] => {
  const angle = (i / LEAVES) * Math.PI * 2;
  const half = (length: number, forward: 1 | -1): ShapePart => {
    const along = (forward * length) / 2;
    return {
      shape: 'cone',
      size: [0.22, length, 0.03],
      at: [Math.cos(angle) - Math.sin(angle) * along, 0.07, Math.sin(angle) + Math.cos(angle) * along],
      rotate: [(forward * Math.PI) / 2, -angle, 0],
      color: '#9fce6e',
      glow: 0,
    };
  };
  return [half(0.42, 1), half(0.22, -1)];
}).flat();

/** Under every nature unit: a thin stem with pointed leaves, so that a crowd's leaves still read as rings. */
export default {
  id: 'controls-side-nature',
  kind: 'effect',
  parts: [...arc({ radius: 1, width: 0.05, top: 0.08, color: '#9fce6e', segments: 24 }), ...parts],
} satisfies VisualDef;
