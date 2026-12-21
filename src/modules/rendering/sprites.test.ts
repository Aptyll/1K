import { expect, test } from 'vitest';
import { FLOATS_PER_SPRITE, encodeSprite } from './sprites';

const base = { shape: 'ring', position: [1, 2, 3], size: [4, 2], color: [1, 0.5, 0] } as const;
const encode = (sprite: Parameters<typeof encodeSprite>[0]) => {
  const out = new Float32Array(FLOATS_PER_SPRITE * 2);
  encodeSprite(sprite, out, FLOATS_PER_SPRITE);
  return [...out.slice(FLOATS_PER_SPRITE)];
};

test('sizes are halved, and the rim defaults to the colour', () => {
  const data = encode(base);
  expect(data.slice(0, 4)).toEqual([1, 2, 3, 0]);
  expect([data[7], data[11]]).toEqual([2, 1]);
  expect(data.slice(16, 19)).toEqual(data.slice(12, 15));
  expect(data[20]).toBe(2);
});

test('a direction is made a unit vector, and flat sprites have their top away from the viewer', () => {
  expect(encode({ ...base, facing: { along: [0, 0, 5] } }).slice(3, 7)).toEqual([1, 0, 0, 1]);
  expect(encode({ ...base, facing: 'ground' }).slice(8, 11)).toEqual([0, 0, -1]);
});
