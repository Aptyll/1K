import { expect, test } from 'vitest';
import { LAND, borderX, roadPostXs } from '@contracts';
import { capsAt, frontLineX, slide } from './front-line';

test('the posts stand on the border while nobody takes land', () => {
  expect(frontLineX({ border: 9, capture: 0 })).toBe(borderX(9));
});

test('the posts creep towards the strip being taken, but stay nearer to the true border', () => {
  for (const capture of [-1, 1]) {
    const moved = frontLineX({ border: 7, capture }) - borderX(7);
    expect(Math.sign(moved)).toBe(capture);
    expect(Math.abs(moved)).toBeLessThan(LAND.stripWidth / 2);
  }
});

test('the posts slide to a new border the same way at any frame rate', () => {
  let x = 0;
  for (let i = 0; i < 60; i++) x = slide(x, 7, 1 / 60);
  expect(x).toBeCloseTo(slide(0, 7, 1));
  expect(x).toBeGreaterThan(6.5);
  expect(x).toBeLessThan(7);
});

test('the posts stand at once where a new match begins', () => {
  expect(slide(35, 0, 1 / 60)).toBe(0);
});

test('a road post wears the cap of the side that holds its strip, wherever the border rests', () => {
  for (let border = 0; border <= LAND.strips; border++) {
    for (const post of roadPostXs(60)) {
      const strip = Math.floor(post / LAND.stripWidth + LAND.strips / 2);
      expect(capsAt(post, frontLineX({ border, capture: 0 }))).toEqual([strip < border ? 'robots' : 'nature']);
    }
  }
});

test('a road post does not change sides before its strip is taken, and shows both while the banners pass', () => {
  expect(capsAt(10.5, frontLineX({ border: 8, capture: 1 }))).toEqual(['nature']);
  expect(capsAt(10.5, 10.5)).toEqual(['robots', 'nature']);
});
