import type { VisualDef } from '@contracts';

/** Half the marked area, in metres, the same as the brackets of build-panel-plot. */
const [X, Z] = [2.95, 2.4];
const WIDTH = 0.16;

/** A closed frame, for plots that the core protects. The open brackets mark the others. */
export default {
  id: 'build-panel-plot-safe',
  kind: 'effect',
  parts: [-1, 1].flatMap((side) => [
    { shape: 'box' as const, size: [2 * X + WIDTH, 0.04, WIDTH] as const, at: [0, 0.1, side * Z] as const, color: '#ffffff', glow: 1 },
    { shape: 'box' as const, size: [WIDTH, 0.04, 2 * Z - WIDTH] as const, at: [side * X, 0.1, 0] as const, color: '#ffffff', glow: 1 },
  ]),
} satisfies VisualDef;
