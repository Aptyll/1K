import { describe, expect, it } from 'vitest';
import { COLOR_BLINDNESS, VISIONS, area, averageLab, changedPixels, covered, difference, grow, labOf, seenAs, separation, shapeDifference, strongestStep, visibleChange } from './pictures';
import type { Lab, Mask, Picture } from './pictures';

const size = 60;
const maskOf = (inside: (x: number, y: number) => boolean): Mask => ({
  width: size,
  height: size,
  data: Uint8Array.from({ length: size * size }, (_, i) => Number(inside(i % size, Math.floor(i / size)))),
});
const paint = (mask: Mask, on: number[], off: number[]): Picture => ({
  width: size,
  height: size,
  data: Uint8ClampedArray.from([...mask.data].flatMap((value) => [...(value ? on : off), 255])),
});
const block = maskOf((x, y) => x >= 20 && x < 40 && y >= 20 && y < 40);

describe('color', () => {
  it('gives white a lightness of 100 and no hue', () => {
    const [l, a, b] = labOf(1, 1, 1);
    expect(l).toBeCloseTo(100, 1);
    expect(Math.hypot(a, b)).toBeLessThan(0.1);
  });
  it('keeps white and grey the same in every kind of vision', () => {
    for (const matrix of Object.values(COLOR_BLINDNESS)) {
      for (const row of matrix) expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 3);
    }
  });
  it('brings red and green closer without red or green cones', () => {
    const gap = (vision: (typeof VISIONS)[number]) => difference(labOf(...seenAs(vision, 0.4, 0.05, 0.03)), labOf(...seenAs(vision, 0.03, 0.16, 0.03)));
    expect(gap('deuteranopia')).toBeLessThan(gap('normal') / 2);
    expect(gap('tritanopia')).toBeGreaterThan(gap('normal') / 2);
  });
  it('averages only the chosen area', () => {
    const picture = paint(block, [255, 255, 255], [0, 0, 0]);
    expect(averageLab(picture, covered(block))![0]).toBeCloseTo(100, 1);
    expect(averageLab(picture, [])).toBeNull();
  });
});

describe('shapes', () => {
  it('grows a mask on every side', () => {
    expect(area(grow(block, 3))).toBe(26 * 26);
  });
  it('separates a light unit from a dark road, and not from a road of its own color', () => {
    expect(separation(paint(block, [230, 230, 230], [70, 80, 90]), block)).toMatchObject({ outline: 1 });
    expect(separation(paint(block, [72, 82, 92], [70, 80, 90]), block)).toMatchObject({ outline: 0 });
  });
  it('compares outlines whatever their size or place', () => {
    const small = maskOf((x, y) => x >= 5 && x < 15 && y >= 40 && y < 50);
    const long = maskOf((x, y) => x >= 5 && x < 45 && y >= 20 && y < 30);
    expect(shapeDifference(block, small)).toBeLessThan(0.05);
    expect(shapeDifference(block, long)).toBeCloseTo(0.75, 1);
  });
  it('counts only changes that are clearly visible', () => {
    const before = paint(block, [100, 100, 100], [0, 0, 0]);
    expect(visibleChange(before, paint(block, [110, 110, 110], [0, 0, 0]), block)).toBe(0);
    expect(visibleChange(before, paint(block, [200, 100, 100], [0, 0, 0]), block)).toBe(1);
  });
});

it('finds the strongest step along the lane', () => {
  const row = Array.from({ length: 40 }, (_, i): Lab => [i < 25 ? 30 : 50, 0, 0]);
  expect(strongestStep(row, 3)).toEqual({ index: 25, size: 20, next: 0 });
});

describe('changedPixels', () => {
  const ground = paint(block, [90, 90, 90], [90, 90, 90]);
  it('finds exactly what was added', () => {
    expect(changedPixels(paint(block, [255, 255, 255], [90, 90, 90]), ground, VISIONS, 20).data).toEqual(block.data);
  });
  it('leaves out a change that some people cannot see', () => {
    // About as light as the ground, so that only its hue differs.
    const hue = paint(block, [140, 72, 72], [90, 90, 90]);
    expect(area(changedPixels(hue, ground, ['normal'], 20))).toBe(area(block));
    expect(area(changedPixels(hue, ground, ['normal', 'grayscale'], 20))).toBe(0);
  });
});
