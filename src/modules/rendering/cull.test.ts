import { expect, test } from 'vitest';
import { planesOf, touches } from './cull';
import { viewProjection } from './matrix';

test('spheres in view are kept and others are not', () => {
  const planes = planesOf(viewProjection({ eye: [0, 0, 10], target: [0, 0, 0], fovY: Math.PI / 2 }, 1));
  expect(touches(planes, [0, 0, 0], 1)).toBe(true);
  // The view is 10 m wide to each side here, and its edge leans at 45 degrees.
  expect(touches(planes, [12, 0, 0], 1)).toBe(false);
  expect(touches(planes, [12, 0, 0], 1.5)).toBe(true);
  expect(touches(planes, [0, -12, 0], 1)).toBe(false);
  // Behind the camera, and beyond the far end.
  expect(touches(planes, [0, 0, 12], 1)).toBe(false);
  expect(touches(planes, [0, 0, -600], 1)).toBe(false);
});
