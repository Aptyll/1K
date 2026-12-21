import { expect, it } from 'vitest';
import { toScreen } from './projection';

const view = { eye: [0, 40, 40], target: [0, 0, 0], fovY: 0.35 } as const;

it('puts the point the camera looks at in the middle, and hides what is behind it', () => {
  const middle = toScreen([0, 0, 0], view, 1600, 900)!;
  expect(middle.x).toBeCloseTo(800);
  expect(middle.y).toBeCloseTo(450);
  expect(toScreen([5, 0, 0], view, 1600, 900)!.x).toBeGreaterThan(800);
  expect(toScreen([0, 0, 5], view, 1600, 900)!.y).toBeGreaterThan(450);
  expect(toScreen([0, 80, 80], view, 1600, 900)).toBeNull();
});
