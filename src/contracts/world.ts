/**
 * World conventions. 1 unit = 1 metre. Right-handed, Y up.
 *
 *   +X  right, towards nature's base (robots start on the left, at -X)
 *   +Y  up, with the ground surface at Y = 0
 *   +Z  towards the camera
 *
 * Heading is a rotation about Y in radians. A model is authored facing +Z, so
 * heading 0 faces the camera, +PI/2 faces right and -PI/2 faces left.
 */
export type Vec3 = readonly [x: number, y: number, z: number];

export type Side = 'robots' | 'nature';

export const FIELD = {
  /** The field runs from x = -halfLength to +halfLength. */
  halfLength: 60,
  /** Units fight inside |z| <= laneHalfWidth. */
  laneHalfWidth: 10,
  /**
   * The battlefield module dresses |z| <= halfWidth, and the environment
   * modules dress everything beyond it on their own half (robots x < 0, nature x > 0).
   */
  halfWidth: 18,
  /** Bases stand at x = -baseX (robots) and x = +baseX (nature). */
  baseX: 50,
} as const;

export const BUILD_SLOTS_PER_SIDE = 12;

/** -1 for robots (left), +1 for nature (right). */
export const sideSign = (side: Side): -1 | 1 => (side === 'robots' ? -1 : 1);

/** Centre of a build slot. Slots 0-5 are behind the lane, 6-11 in front, counted from the base outwards. */
export function buildSlotPosition(side: Side, slot: number): { x: number; z: number } {
  const column = slot % 6;
  const nearCamera = slot >= 6;
  return { x: sideSign(side) * (44 - column * 6), z: nearCamera ? 14 : -14 };
}

/** Heading that faces a ground direction. */
export const headingOf = (dirX: number, dirZ: number): number => Math.atan2(dirX, dirZ);
