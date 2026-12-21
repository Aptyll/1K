import type { ShapePart } from '@contracts';

interface Arc {
  radius: number;
  width: number;
  /** Height of the upper face. */
  top: number;
  color: string;
  glow?: number;
  /** Straight pieces that make up the arc. */
  segments: number;
  /** In radians. A full circle by default. */
  from?: number;
  sweep?: number;
}

/** A flat arc on the ground, around the origin. */
export function arc({ radius, width, top, color, glow = 0, segments, from = 0, sweep = Math.PI * 2 }: Arc): ShapePart[] {
  const step = sweep / segments;
  // Measured along the outer edge, so that no gaps show there.
  const length = 2 * (radius + width / 2) * Math.tan(step / 2);
  return Array.from({ length: segments }, (_, i) => {
    const angle = from + (i + 0.5) * step;
    return {
      shape: 'box',
      size: [width, 0.03, length],
      at: [Math.cos(angle) * radius, top - 0.015, Math.sin(angle) * radius],
      rotate: [0, -angle, 0],
      color,
      glow,
    };
  });
}
