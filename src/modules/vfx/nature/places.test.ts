import { expect, test } from 'vitest';
import { createPlayer } from '../player';
import { createPlaces } from './places';

test('a place is taken for a moment, and only near by', () => {
  const player = createPlayer({ draw() {}, addStatic: () => () => {}, clipLength: () => undefined });
  const take = createPlaces(1, 0.3);
  expect(take(player, [0, 0, 0])).toBe(true);
  expect(take(player, [0.5, 0, 0])).toBe(false);
  expect(take(player, [2, 0, 0])).toBe(true);
  player.clear();
  player.frame(0.4, []);
  expect(take(player, [0.5, 0, 0])).toBe(true);
});
