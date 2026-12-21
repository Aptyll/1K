import type { ShapePart, VisualDef } from '@contracts';

const SEGMENTS = 40;

/** A flat ring with a radius of 1 m, tinted and scaled where it is drawn. */
const parts = Array.from({ length: SEGMENTS }, (_, i): ShapePart => {
  const angle = (i / SEGMENTS) * Math.PI * 2;
  return {
    shape: 'box',
    size: [0.09, 0.03, 0.17],
    at: [Math.cos(angle), 0.06, Math.sin(angle)],
    rotate: [0, -angle, 0],
    color: '#ffffff',
    glow: 1,
  };
});

export default { id: 'controls-ring', kind: 'effect', parts } satisfies VisualDef;
