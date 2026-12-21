import { expect, it } from 'vitest';
import { shieldGlow } from './shield-glow';

const times = Array.from({ length: 700 }, (_, i) => i / 100);

it('rests, then rises gently and stays weaker than a safe core', () => {
  const glow = times.map((time) => shieldGlow(time, 0));
  expect(Math.max(...glow)).toBeCloseTo(1.25);
  expect(Math.min(...glow)).toBe(1);
  expect(glow.filter((g) => g === 1).length).toBeGreaterThan(times.length / 2);
  for (let i = 1; i < glow.length; i++) expect(Math.abs(glow[i]! - glow[i - 1]!)).toBeLessThan(0.01);
});

it('does not light neighbouring plots at the same moment', () => {
  const peak = times.find((time) => shieldGlow(time, 3) > 1.249)!;
  for (const neighbour of [2, 4, 6]) expect(shieldGlow(peak, neighbour)).toBeLessThan(1.1);
});
