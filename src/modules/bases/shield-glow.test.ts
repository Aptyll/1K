import { expect, it } from 'vitest';
import { shieldGlow } from './shield-glow';

const times = Array.from({ length: 700 }, (_, i) => i / 100);
const red = (time: number, plot: number) => shieldGlow('robots', time, plot)[0];

it('rests for more than half of the time, then rises and falls gently', () => {
  const glow = times.map((time) => red(time, 0));
  expect(Math.max(...glow)).toBeCloseTo(1.3);
  expect(glow.filter((g) => g === 1).length).toBeGreaterThan(times.length / 2);
  for (let i = 1; i < glow.length; i++) expect(Math.abs(glow[i]! - glow[i - 1]!)).toBeLessThan(0.01);
});

it('does not light neighbouring plots at the same moment', () => {
  const peak = times.find((time) => red(time, 3) > 1.299)!;
  for (const neighbour of [2, 4, 6]) expect(red(peak, neighbour)).toBeLessThan(1.12);
});
