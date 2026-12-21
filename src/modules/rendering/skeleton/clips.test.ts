import { expect, test } from 'vitest';
import { clipProgress, sampleTrack } from './clips';

const closeTo = (values: readonly number[]) => values.map((value) => expect.closeTo(value, 5));

test('idle and move repeat, and the others hold their ends', () => {
  expect(clipProgress('move', 2.5, 2)).toBeCloseTo(0.25);
  expect(clipProgress('move', -0.5, 2)).toBeCloseTo(0.75);
  expect(clipProgress('attack', 5, 2)).toBe(1);
  expect(clipProgress('spawn', -1, 2)).toBe(0);
  expect(clipProgress('move', 3, 0)).toBe(0);
});

test('turns take the short way round and keep their size', () => {
  const half = Math.SQRT1_2;
  // The second key is a quarter turn about Y, written with the opposite sign.
  const track = { node: 0, path: 'rotation' as const, times: [0, 1], values: [0, 0, 0, 1, 0, -half, 0, -half], interpolation: 'LINEAR' as const };
  const eighth = Math.PI / 8;
  expect(sampleTrack(track, 0.5)).toEqual(closeTo([0, Math.sin(eighth), 0, Math.cos(eighth)]));
});

test('every kind of key is read, and time outside the keys holds the ends', () => {
  const track = { node: 0, path: 'translation' as const, times: [1, 3], values: [0, 0, 0, 4, 0, 0] };
  expect(sampleTrack({ ...track, interpolation: 'LINEAR' }, 1.5)).toEqual([1, 0, 0]);
  expect(sampleTrack({ ...track, interpolation: 'STEP' }, 2.9)).toEqual([0, 0, 0]);
  expect(sampleTrack({ ...track, interpolation: 'LINEAR' }, 0)).toEqual([0, 0, 0]);
  expect(sampleTrack({ ...track, interpolation: 'LINEAR' }, 9)).toEqual([4, 0, 0]);
  // Straight tangents of 2 per second give a straight line.
  const values = [2, 0, 0, 0, 0, 0, 2, 0, 0, /* second key */ 2, 0, 0, 4, 0, 0, 2, 0, 0];
  expect(sampleTrack({ ...track, values, interpolation: 'CUBICSPLINE' }, 1.5)).toEqual(closeTo([1, 0, 0]));
});
