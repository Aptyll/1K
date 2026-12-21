import type { Vec3 } from './world';

/**
 * - glow: a round falloff with no edge
 * - disc: a filled circle
 * - ring: a circle's outline
 * - arc: part of a ring, centred on the sprite's right
 * - plate: a filled rectangle with cut corners and a brighter border
 * - band: a filled strip, bright along its top edge and fading to nothing at its bottom
 * - frame: a rectangle's outline
 * - brackets: only the four corners of a frame
 * - streak: a pointed line, bright at its right end and fading to its left
 * - spike: a straight-sided point that starts at the centre and reaches the right end
 * - leaf: a filled shape with a point at each end
 */
export type SpriteShape = 'glow' | 'disc' | 'ring' | 'arc' | 'plate' | 'band' | 'frame' | 'brackets' | 'streak' | 'spike' | 'leaf';

/** A flat blended shape for effects, drawn over the solid world for this frame only. */
export interface Sprite {
  shape: SpriteShape;
  /** Its centre. */
  position: Vec3;
  /** Full width and height in metres. */
  size: readonly [width: number, height: number];
  /**
   * - camera (default): always faces the viewer
   * - ground: lies flat, with its right towards +X and its top away from the viewer
   * - { along }: its right points along a direction, and it rolls to face the viewer
   * - { right, up }: fixed in the world. Both are unit vectors at a right angle.
   */
  facing?: 'camera' | 'ground' | { along: Vec3 } | { right: Vec3; up: Vec3 };
  /** Anticlockwise turn in its own plane, in radians. Ignored with `along`. */
  turn?: number;
  /** Linear RGB at the heart of the shape. May go above 1. */
  color: Vec3;
  /** Linear RGB towards its edge. Default is `color`. */
  rim?: Vec3;
  /** 0 is invisible, 1 is solid. */
  opacity?: number;
  /** 0 covers what is behind like paint, 1 adds to it like light. Stacked light turns white, so prefer 0.3 to 0.7. */
  glow?: number;
  /** Line width in metres, for outlined shapes. */
  line?: number;
  /** Portion that is present, 0 to 1: how far round an arc goes, how long each bracket is, or how wide a band's bottom is. */
  portion?: number;
  /** Moves it towards the viewer in depth only, in metres, so that it does not cut into what it touches. */
  lift?: number;
}
