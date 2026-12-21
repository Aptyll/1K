import type { ClipName, UnitView } from '@contracts';
import type { UnitMemory } from './memory';

/** How one unit is held in one frame. */
export interface Pose {
  clip: ClipName;
  /** Time inside the clip. */
  seconds: number;
  /** Radians the whole model leans forwards. */
  lean?: number;
  /** Metres the whole model is lifted. */
  lift?: number;
}

/** Each side has one of these, in robots.ts and nature.ts. */
export type PoseUnit = (unit: UnitView, memory: Readonly<UnitMemory>) => Pose;
