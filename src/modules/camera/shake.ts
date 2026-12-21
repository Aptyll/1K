import type { CameraView, Vec3 } from '@contracts';

/** The furthest the picture moves, as a share of the distance to the ground. About 9 pixels on a 1080p screen. */
const REACH = 0.0025;
const FADE_SECONDS = 0.6;

/** Smooth and never quite repeating, from -1 to 1. */
const wobble = (time: number, seed: number): number =>
  (Math.sin(time * 41 + seed) + Math.sin(time * 67 + seed * 2.3)) / 2;

/** A short, soft shake for the few biggest moments. Slides the view without turning it, so aim stays true. */
export class Shake {
  private strength = 0;
  private time = 0;

  /** From 0 to 1. A weaker hit never adds to a stronger one, so a long fight cannot build up. */
  hit(strength: number): void {
    this.strength = Math.max(this.strength, Math.min(1, strength));
  }

  apply(view: CameraView, dt: number): CameraView {
    this.time += dt;
    this.strength = Math.max(0, this.strength - dt / FADE_SECONDS);
    if (!this.strength) return view;
    const { eye, target } = view;
    const size = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]) * REACH * this.strength ** 2;
    const across = wobble(this.time, 0) * size;
    const away = wobble(this.time, 9) * size;
    const slide = ([x, y, z]: Vec3): Vec3 => [x + across, y, z + away];
    return { ...view, eye: slide(eye), target: slide(target) };
  }
}
