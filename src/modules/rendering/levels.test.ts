import { expect, test } from 'vitest';
import { levelFor } from './levels';

test('a model gets simpler as it takes up less of the screen', () => {
  const quarterTurn = Math.PI / 2; // the screen is twice as high as it is far away
  const at = (distance: number, size = 2) => levelFor([0.4, 0.1], size, distance, quarterTurn);
  expect([1, 2.4, 2.6, 9.9, 10.1, 1000].map((distance) => at(distance))).toEqual([0, 0, 1, 1, 2, 2]);
  // Twice as large is as good as half as far.
  expect(at(5, 4)).toBe(at(2.5));
  // The camera inside a model, and a model with one version.
  expect(at(0)).toBe(0);
  expect(levelFor([], 2, 1000, quarterTurn)).toBe(0);
});
