import type { CameraView, Vec3 } from '@contracts';
import { cross, dot, normalize, subtract } from './matrix';
import type { Mat4 } from './matrix';

/** Surfaces between these heights receive shadows. Above, everything is in the sun. The river is the lowest. */
const LOWEST = -8.5;
const HIGHEST = 7;
/** The tallest thing that throws a shadow. */
const TALLEST_CASTER = 25;
/** How far shadows reach, as a multiple of the distance from the eye to what it looks at. */
const REACH = 3;
/** The covered area grows in steps of this many metres, so that small zooms do not make edges crawl. */
const STEP = 4;

export interface ShadowFit {
  /** World to the shadow map: x and y from -1 to 1, depth from 0 (at the sun) to 1. */
  matrix: Mat4;
  /** Size of a shadow texel in metres, across the map's wider side. */
  texel: number;
}

/** The part of the world that a camera sees between LOWEST and HIGHEST, as the corners of a solid. */
export function visibleCorners({ eye, target, fovY }: CameraView, aspect: number): Vec3[] {
  const forward = normalize(subtract(target, eye));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const reach = Math.hypot(...subtract(target, eye)) * REACH;
  const tan = Math.tan(fovY / 2);
  const corners: Vec3[] = [];
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const ray = [0, 1, 2].map((k) => forward[k]! + right[k]! * sx * tan * aspect + up[k]! * sy * tan) as [number, number, number];
    const heightAt = (height: number) => (height - eye[1]) / ray[1];
    // Rays that point down enter at the top of the layer and leave at the bottom. Others are cut off at the reach.
    const [enter, leave] = ray[1] < 0 ? [heightAt(HIGHEST), heightAt(LOWEST)] : [0, eye[1] > HIGHEST ? 0 : heightAt(HIGHEST)];
    for (const t of [enter, leave]) {
      const along = Math.min(reach, Math.max(0, t));
      corners.push([eye[0] + ray[0] * along, eye[1] + ray[1] * along, eye[2] + ray[2] * along]);
    }
  }
  return corners;
}

/**
 * Lays the shadow map over what the camera sees. The map only moves by whole
 * texels, so shadow edges hold still while the camera slides.
 */
export function fitShadow(view: CameraView, aspect: number, sunDirection: Vec3, resolution: number): ShadowFit {
  const toSun = normalize([sunDirection[0], Math.max(sunDirection[1], 0.1), sunDirection[2]]);
  const right = normalize(cross(Math.abs(toSun[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1], toSun));
  const up = cross(toSun, right);
  const corners = visibleCorners(view, aspect);

  const range = (axis: Vec3): [number, number] => {
    const values = corners.map((corner) => dot(corner, axis));
    return [Math.min(...values), Math.max(...values)];
  };
  const cover = (axis: Vec3) => {
    const [low, high] = range(axis);
    const size = Math.ceil((high - low + 1) / STEP) * STEP;
    const texel = size / resolution;
    return { size, texel, middle: Math.round((low + high) / 2 / texel) * texel };
  };
  const across = cover(right);
  const along = cover(up);
  const [far, near] = range(toSun);
  const start = near + (TALLEST_CASTER - LOWEST) / toSun[1];
  const depth = start - far + 1;

  const row = (axis: Vec3, scale: number) => axis.map((value) => value * scale);
  const [x, y, z] = [row(right, 2 / across.size), row(up, 2 / along.size), row(toSun, -1 / depth)];
  const matrix = new Float32Array([
    x[0]!, y[0]!, z[0]!, 0,
    x[1]!, y[1]!, z[1]!, 0,
    x[2]!, y[2]!, z[2]!, 0,
    (-2 * across.middle) / across.size, (-2 * along.middle) / along.size, start / depth, 1,
  ]);
  return { matrix, texel: Math.max(across.texel, along.texel) };
}
