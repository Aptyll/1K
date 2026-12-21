import { describe, expect, it } from 'vitest';
import { sunPose } from './sun';

describe('sunPose', () => {
  it('keeps the axis of the flames still while they turn', () => {
    for (const time of [0, 1.3, 4, 7.7, 11, 14]) {
      const { heading: h, pitch: p, roll: r } = sunPose(time);
      // Up (0, 1, 0), after the roll about Z, the pitch about X and the heading about Y.
      const [x, y, z] = [-Math.sin(r), Math.cos(r) * Math.cos(p), Math.cos(r) * Math.sin(p)];
      const axis = [x * Math.cos(h) + z * Math.sin(h), y, z * Math.cos(h) - x * Math.sin(h)];
      expect(axis[0]).toBeCloseTo(0);
      expect(axis[1]).toBeCloseTo(Math.cos((36 * Math.PI) / 180));
      expect(axis[2]).toBeCloseTo(Math.sin((36 * Math.PI) / 180));
    }
  });
});
