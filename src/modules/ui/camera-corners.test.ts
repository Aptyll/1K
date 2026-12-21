import { expect, it } from 'vitest';
import { cameraCorners } from './camera-corners';

it('finds the ground under a camera that looks down at an angle', () => {
  // 45 degrees down, with a view 90 degrees tall: the bottom edge is straight below, and the top edge is level.
  const [topLeft, , bottomRight, bottomLeft] = cameraCorners({ eye: [5, 10, 10], target: [5, 0, 0], fovY: Math.PI / 2 }, 1);
  expect(bottomLeft!.z).toBeCloseTo(10);
  expect(bottomRight!.x - 5).toBeCloseTo(5 - bottomLeft!.x);
  expect(bottomLeft!.x).toBeLessThan(5);
  expect(topLeft!.z).toBeLessThan(-100);
});
