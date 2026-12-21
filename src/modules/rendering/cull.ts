import type { Vec3 } from '@contracts';
import type { Mat4 } from './matrix';

type Plane = readonly [x: number, y: number, z: number, offset: number];

/** The six sides of what a projection shows, pointing inwards, with unit length. */
export function planesOf(m: Mat4): Plane[] {
  const row = (r: number) => [m[r]!, m[4 + r]!, m[8 + r]!, m[12 + r]!] as const;
  const [x, y, z, w] = [row(0), row(1), row(2), row(3)];
  const combine = (a: Plane, b: Plane, sign: number): Plane => {
    const sum = a.map((value, i) => value + sign * b[i]!);
    const length = Math.hypot(sum[0]!, sum[1]!, sum[2]!);
    return [sum[0]! / length, sum[1]! / length, sum[2]! / length, sum[3]! / length];
  };
  return [combine(w, x, 1), combine(w, x, -1), combine(w, y, 1), combine(w, y, -1), combine(z, z, 0), combine(w, z, -1)];
}

/** Whether a sphere is at least partly inside. A sphere near a corner may count as inside when it is not. */
export const touches = (planes: readonly Plane[], [x, y, z]: Vec3, radius: number): boolean =>
  planes.every(([a, b, c, d]) => a * x + b * y + c * z + d >= -radius);
