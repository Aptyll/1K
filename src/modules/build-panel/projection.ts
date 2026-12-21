import type { CameraView, Vec3 } from '@contracts';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Where a point in the world shows, in CSS pixels, or null if it is behind the camera. */
export function toScreen(point: Vec3, { eye, target, fovY }: CameraView, width: number, height: number): { x: number; y: number } | null {
  const forward = unit(sub(target, eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const offset = sub(point, eye);
  const depth = dot(offset, forward);
  if (depth < 0.1) return null;
  const scale = height / 2 / Math.tan(fovY / 2) / depth;
  return { x: width / 2 + dot(offset, right) * scale, y: height / 2 - dot(offset, up) * scale };
}
