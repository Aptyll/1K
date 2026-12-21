import type { CameraView, Vec3 } from '@contracts';
import { expect, test } from 'vitest';
import { fitShadow, visibleCorners } from './shadow-fit';

const SUN: Vec3 = [-0.37, 0.77, 0.53];
const gameView = (x: number, distance = 56): CameraView => ({ eye: [x, distance * 0.74, distance * 0.67], target: [x, 0, 0], fovY: 0.42 });
const project = (m: Float32Array, [x, y, z]: Vec3) => [0, 1, 2].map((row) => m[row]! * x + m[4 + row]! * y + m[8 + row]! * z + m[12 + row]!);

test('everything in view, and what stands between it and the sun, is on the map', () => {
  const views = [gameView(0), gameView(40, 90), { eye: [0, 1.5, 12], target: [0, 1.5, 0], fovY: 0.6 } satisfies CameraView];
  for (const view of views) {
    const { matrix } = fitShadow(view, 16 / 9, SUN, 2048);
    for (const corner of visibleCorners(view, 16 / 9)) {
      const rise = (20 - corner[1]) / SUN[1];
      const caster = corner.map((value, k) => value + SUN[k]! * rise) as unknown as Vec3;
      for (const point of [corner, caster]) {
        const [x, y, depth] = project(matrix, point);
        expect(Math.max(Math.abs(x!), Math.abs(y!))).toBeLessThanOrEqual(1);
        expect(depth).toBeGreaterThan(0);
        expect(depth).toBeLessThan(1);
      }
    }
  }
});

test('the river at the bottom of the gorge is on the map', () => {
  for (const distance of [30, 48, 90]) {
    const view = gameView(0, distance);
    const { matrix } = fitShadow(view, 16 / 9, SUN, 2048);
    // The lowest corners of the view, moved back up along their rays to the water.
    for (const corner of visibleCorners(view, 16 / 9).filter(([, y]) => y < -8)) {
      const share = (view.eye[1] + 8) / (view.eye[1] - corner[1]);
      const water = corner.map((value, k) => view.eye[k]! + (value - view.eye[k]!) * share) as unknown as Vec3;
      const [x, y, depth] = project(matrix, water);
      expect(Math.max(Math.abs(x!), Math.abs(y!), depth!)).toBeLessThan(1);
    }
  }
  expect(visibleCorners(gameView(0), 16 / 9).filter(([, y]) => y < -8)).toHaveLength(4);
});

test('nearer to the sun is a smaller depth', () => {
  const { matrix } = fitShadow(gameView(0), 16 / 9, SUN, 2048);
  expect(project(matrix, SUN)[2]).toBeLessThan(project(matrix, [0, 0, 0])[2]!);
});

test('sliding the camera moves the map by whole texels', () => {
  const at = (x: number) => project(fitShadow(gameView(x), 16 / 9, SUN, 2048).matrix, [3, 0, 2]).map((value) => ((value + 1) / 2) * 2048);
  const [x0, y0] = at(0);
  for (const slide of [0.013, 0.4, 7.77]) {
    const [x, y] = at(slide);
    for (const moved of [x! - x0!, y! - y0!]) expect(Math.abs(moved - Math.round(moved))).toBeLessThan(0.01);
  }
});

test('the game view gets sharp shadows', () => {
  expect(fitShadow(gameView(0), 16 / 9, SUN, 2048).texel).toBeLessThan(0.04);
});
