import type { Vec3 } from '@contracts';
import { mix, snapIn, span, easeIn } from '../motion';

/** Colours and timing that only nature uses. */

/** Linear RGB. The art guide allows nature one glow colour, blossom pink. Tone mapping pales anything much above 1. */
export const PINK: Vec3 = [0.95, 0.06, 0.4];
export const BLUSH: Vec3 = [1.2, 0.5, 0.82];
/** Painted, not lit: healing and birth are never confused with harm. */
export const LIME: Vec3 = [0.72, 0.85, 0.2];
/** Pale enough to stand out on nature's own green units. */
export const SPRING: Vec3 = [1.25, 1.35, 0.9];
export const SHADE: Vec3 = [0.012, 0.018, 0.012];

export const TAU = Math.PI * 2;
export const easeInOut = (t: number): number => t * t * (3 - 2 * t);

/** Springs up past full size, settles, holds, then shrinks from `wilt` until `gone`. */
export const lifeSize = (age: number, start: number, grown: number, wilt: number, gone: number): number =>
  age <= start || age >= gone ? 0 : Math.max(0, snapIn(span(age, start, grown))) * (1 - easeIn(span(age, wilt, gone)));

/** A repeatable number from 0 to 1 for piece `index` of an effect, so that `draw` needs no memory. */
export function pick(seed: number, index: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The same, from `low` to `high`. */
export const pickBetween = (seed: number, index: number, low: number, high: number): number => mix(low, high, pick(seed, index));
