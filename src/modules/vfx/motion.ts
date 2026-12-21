import type { Vec3 } from '@contracts';

/** Timing curves and small vector helpers shared by both sides' effects. */

export const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How far `age` is from `start` to `end`, 0 to 1. */
export const span = (age: number, start: number, end: number): number => clamp01((age - start) / (end - start));

/** Fast, then settling. */
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
/** Slow, then rushing. */
export const easeIn = (t: number): number => t ** 3;
/** Overshoots a little before it settles, like a part locking into place. */
export const snapIn = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export const add = (a: Vec3, b: Vec3, scale = 1): Vec3 => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
export const mixVec = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const scaled = (a: Vec3, scale: number): Vec3 => [a[0] * scale, a[1] * scale, a[2] * scale];
export const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Unit vector from a to b, or +X when they are the same point. */
export const towards = (a: Vec3, b: Vec3): Vec3 => {
  const length = distance(a, b);
  return length < 1e-6 ? [1, 0, 0] : [(b[0] - a[0]) / length, (b[1] - a[1]) / length, (b[2] - a[2]) / length];
};

const GRAVITY = 16;

/** Where a thrown piece is, landing on the ground and bouncing twice before it rests. `floor` is its resting height. */
export function tossed(from: Vec3, velocity: Vec3, age: number, floor: number): { position: Vec3; resting: boolean } {
  let [y, up, left, slide] = [from[1], velocity[1], age, 0];
  let push = 1;
  for (let bounce = 0; bounce < 3; bounce++) {
    const drop = Math.max(0, y - floor);
    const airtime = (up + Math.sqrt(up * up + 2 * GRAVITY * drop)) / GRAVITY;
    if (left < airtime) {
      slide += left * push;
      const height = y + up * left - (GRAVITY * left * left) / 2;
      return { position: [from[0] + velocity[0] * slide, height, from[2] + velocity[2] * slide], resting: false };
    }
    slide += airtime * push;
    left -= airtime;
    up = (GRAVITY * airtime - up) * 0.35;
    y = floor;
    push *= 0.5;
  }
  return { position: [from[0] + velocity[0] * slide, floor, from[2] + velocity[2] * slide], resting: true };
}
