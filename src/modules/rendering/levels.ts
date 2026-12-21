/**
 * Which version of a model to draw, from 0 for the full one. `limits` holds, for each
 * version but the last, the part of the screen's height below which the next one is drawn.
 */
export function levelFor(limits: readonly number[], size: number, distance: number, fovY: number): number {
  const screenHeight = 2 * distance * Math.tan(fovY / 2);
  const level = limits.findIndex((limit) => size >= limit * screenHeight);
  return level < 0 ? limits.length : level;
}
