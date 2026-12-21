import type { BuildingState } from './match';
import { plotPosition, sideSign } from './world';
import type { Vec3 } from './world';

/** By level. Kept small enough that a full base never hides the row behind it, or outshines the units. */
const SCALE = { 1: 0.78, 2: 0.86, 3: 0.94 } as const;
/** Radians. Buildings open towards the lane and the camera, turned a little towards the enemy. */
const TURN = 0.35;

/** Where and how a building stands, ready for a draw item. For its model, and for any effect that has to match it. */
export function buildingPose({ plot, side, level }: Pick<BuildingState, 'plot' | 'side' | 'level'>): { position: Vec3; heading: number; scale: number } {
  const { x, z } = plotPosition(plot);
  return { position: [x, 0, z], heading: -sideSign(side) * TURN, scale: SCALE[level] };
}
