import type { ShapePart, VisualDef } from '@contracts';

/** Half the marked area, in metres: a little larger than the biggest building. */
const [X, Z] = [2.95, 2.4];
const ARM = 1.3;
const WIDTH = 0.16;

/** Four corner brackets, tinted where they are drawn. */
const parts = [-1, 1].flatMap((sx) =>
  [-1, 1].flatMap((sz): ShapePart[] => [
    { shape: 'box', size: [ARM, 0.04, WIDTH], at: [sx * (X - ARM / 2), 0.1, sz * Z], color: '#ffffff', glow: 1 },
    { shape: 'box', size: [WIDTH, 0.04, ARM], at: [sx * X, 0.1, sz * (Z - ARM / 2 + WIDTH / 2)], color: '#ffffff', glow: 1 },
  ]),
);

export default { id: 'build-panel-plot', kind: 'effect', parts } satisfies VisualDef;
