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
} & (
  | { parts: readonly ShapePart[] }
  /** URL of a .glb: `import model from './<id>.glb?url'`. */
  | { model: string }
);

/** Animation clip names every unit model uses inside its .glb. */
export type ClipName = 'idle' | 'move' | 'attack' | 'death' | 'spawn';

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
  /** Pose to show. Renderers without skinning ignore it. */
  clip?: { name: ClipName; seconds: number };
}
