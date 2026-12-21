import type { Vec3 } from '@contracts';
import { describe, expect, it } from 'vitest';
import { presets } from './index';
import { linear, resolvePreset } from './resolve';
import { lightness, shade, toneMap } from './shade';

const clearDay = presets.get('clear-day')!;

describe('resolvePreset', () => {
  it('turns benchmark angles into game directions', () => {
    const from = (azimuth: number, elevation = 0): Vec3 =>
      resolvePreset({ ...clearDay, key: { ...clearDay.key, azimuth, elevation } }).sunDirection;
    const near = (actual: Vec3, expected: Vec3) => actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!));
    near(from(0), [1, 0, 0]);
    near(from(90), [0, 0, -1]);
    near(from(270), [0, 0, 1]);
    near(from(0, 90), [0, 1, 0]);
  });

  it('shows a white surface facing a Blender sun of strength pi as 1', () => {
    const { sunColor } = resolvePreset({ ...clearDay, key: { ...clearDay.key, strength: Math.PI, color: '#ffffff' } });
    sunColor.forEach((value) => expect(value).toBeCloseTo(1));
  });

  it('counts exposure in stops', () => {
    expect(resolvePreset({ ...clearDay, exposure: 1 }).exposure).toBe(2);
    expect(resolvePreset({ ...clearDay, exposure: -1 }).exposure).toBe(0.5);
  });

  it('rejects a colour that is not hex', () => {
    expect(() => linear('orange')).toThrow('not a colour');
  });
});

describe('toneMap', () => {
  it('never reaches past white, however bright the light', () => {
    for (const value of toneMap([40, 8, 2])) expect(value).toBeLessThanOrEqual(1);
  });

  it('keeps brighter light brighter', () => {
    const steps = [0.02, 0.2, 0.7, 0.8, 1.2, 3].map((value) => lightness(toneMap([value, value, value])));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});

/** Main colours from the art guide, on the ground each side fights on. */
const SIDES = [
  { side: 'robots', shell: '#EFE6D6', ground: '#4B535E', forward: 1 },
  { side: 'nature', shell: '#3FA35F', ground: '#454F42', forward: -1 },
];
/** The art guide's benchmark calls anything closer to the ground than this WEAK. */
const CLEAR_DIFFERENCE = 15;
/** Below this, a dark part such as a leg turns to flat black and loses its shape. */
const CRUSHED = 10;
/** Above this, a pale shell turns to flat white and loses its shape. */
const BLOWN_OUT = 96;
const UP: Vec3 = [0, 1, 0];

describe.each([...presets])('the look "%s"', (_, preset) => {
  const light = resolvePreset(preset);

  it.each([
    ['graphite', '#2B303A'],
    ['plum wood', '#4A2A3C'],
  ])('keeps the shape of %s parts', (_, color) => {
    expect(lightness(shade(linear(color), [0, 0, 1], light))).toBeGreaterThan(CRUSHED);
  });

  it('keeps shadows on the ground above black', () => {
    const shadow = { ...light, sunColor: [0, 0, 0] as const };
    for (const { ground } of SIDES) expect(lightness(shade(linear(ground), UP, shadow))).toBeGreaterThan(CRUSHED);
  });

  describe.each(SIDES)('on $side', ({ shell, forward }) => {
    // The front line moves, so both armies fight on both roads.
    const grounds = SIDES.map(({ ground }) => lightness(shade(linear(ground), UP, light)));
    // Units march along the lane, turned 25 degrees towards the camera, as in the benchmark.
    const turn = (25 * Math.PI) / 180;
    const faces: [string, Vec3][] = [
      ['top', UP],
      ['flank', [0, 0, 1]],
      ['front', [forward * Math.cos(turn), 0, Math.sin(turn)]],
    ];

    it.each(faces)('separates the %s of a unit from both roads', (_, normal) => {
      expect(lightness(shade(linear(shell), normal, light)) - Math.max(...grounds)).toBeGreaterThanOrEqual(CLEAR_DIFFERENCE);
    });

    it('keeps the shape of the brightest surfaces', () => {
      expect(lightness(shade(linear(shell), UP, light))).toBeLessThan(BLOWN_OUT);
    });
  });
});
