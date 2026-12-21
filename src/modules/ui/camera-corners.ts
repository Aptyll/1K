import type { CameraView, Vec3 } from '@contracts';

/** How far the camera counts as seeing, for a corner of the screen that looks at the sky. */
const FAR = 500;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** The ground under each corner of the screen, clockwise from the top left. `aspect` is width over height. */
export function cameraCorners({ eye, target, fovY }: CameraView, aspect: number): { x: number; z: number }[] {
  const forward = normalize(minus(target, eye));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const tall = Math.tan(fovY / 2);
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  return corners.map(([sx, sy]) => {
    const along = (axis: 0 | 1 | 2) => forward[axis] + right[axis] * sx * tall * aspect + up[axis] * sy * tall;
    const drop = -along(1);
    const distance = drop > 0 ? Math.min(FAR, eye[1] / drop) : FAR;
    return { x: eye[0] + along(0) * distance, z: eye[2] + along(2) * distance };
  });
}
