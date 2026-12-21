import type { PointerMode, Settings } from '@contracts';

const SIZES: Record<Settings['interface']['cursorSize'], number> = { normal: 32, large: 48, huge: 64 };

/** Drawn on a 32 x 32 grid. The hot spot is the point that clicks. */
const SHAPES = {
  arrow: { hot: [3, 3], body: '<path d="M3 3 L25 13 L16 16.5 L12 26 Z" fill="#f4efe4" stroke="#14171d" stroke-width="2" stroke-linejoin="round"/>' },
  target: {
    hot: [16, 16],
    body: `<g fill="none" stroke-linecap="round"><g stroke="#14171d" stroke-width="5"><circle cx="16" cy="16" r="8"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6"/></g>
      <g stroke="COLOR" stroke-width="2.4"><circle cx="16" cy="16" r="8"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6"/></g></g><circle cx="16" cy="16" r="1.8" fill="COLOR"/>`,
  },
} as const;

/** A CSS cursor for what the next click will do. */
export function cursorFor(mode: PointerMode['type'], size: Settings['interface']['cursorSize'], own: string, enemy: string): string {
  const { hot, body } = mode === 'select' || mode === 'place' ? SHAPES.arrow : SHAPES.target;
  const pixels = SIZES[size];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="0 0 32 32">${body.replaceAll('COLOR', mode === 'attack-move' ? enemy : own)}</svg>`;
  const at = hot.map((value) => Math.round((value * pixels) / 32)).join(' ');
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${at}, ${mode === 'select' ? 'default' : 'crosshair'}`;
}
