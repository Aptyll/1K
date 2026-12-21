import type { Vec3 } from './world';

export type VisualKind = 'unit' | 'building' | 'prop' | 'effect';

/** A coloured primitive for placeholders. Its centre sits at `at`, in metres. */
export interface ShapePart {
  shape: 'box' | 'sphere' | 'cylinder' | 'cone';
  /** Full width (X), height (Y) and depth (Z). */
  size: Vec3;
  at: Vec3;
  /** Rotation about X, then Y, then Z, in radians. */
  rotate?: Vec3;
  /** sRGB hex, such as '#ff8800'. */
  color: string;
  /** Emitted light: 0 is none, 1 is as bright as the colour, higher is brighter. */
  glow?: number;
}

/**
 * How something looks. The default export of `content/<id>/visual.ts` in any
 * module, found automatically. The id is the folder name.
 */
export type VisualDef = {
  id: string;
  kind: VisualKind;
  /**
   * Load before the match starts. Only for what is on screen in the first
   * seconds, because players wait for it. Everything else loads while they play.
   */
  early?: true;
  /** A test piece that no match uses. Only `?view=gallery` loads it. */
  galleryOnly?: true;
} & (
  | { parts: readonly ShapePart[] }
  /** URL of a .glb: `import model from './<id>.glb?url'`. */
  | { model: string }
);

/** Animation clip names every unit model uses inside its .glb. */
export type ClipName = 'idle' | 'move' | 'attack' | 'hit' | 'death' | 'spawn';

/** A moment of a clip. `idle` and `move` repeat. The others play once and hold their last pose. */
export interface ClipMoment {
  name: ClipName;
  /** Time since the clip began. */
  seconds: number;
}

/** One copy of a visual in the world. */
export interface DrawItem {
  visual: string;
  position: Vec3;
  /** See world.ts. Default 0. */
  heading?: number;
  /** Radians. Positive leans the model forwards. */
  pitch?: number;
  /** Radians. */
  roll?: number;
  /** Uniform. Default 1. */
  scale?: number;
  /** Linear multiplier on the colour. Default white. */
  tint?: Vec3;
  /** Pose to show, for models with clips. Without one, the model stands in its rest pose. */
  clip?: ClipMoment;
  /** The clip being left, for a smooth change. Its weight goes from 1 (all of it) to 0. */
  clipFrom?: ClipMoment & { weight: number };
}
