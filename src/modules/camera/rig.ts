import { FIELD } from '@contracts';
import type { CameraInput, CameraView } from '@contracts';

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The shared art scene (`CAMERA` in tools/art/benchmark/benchmark.py) uses this pitch and lens. */
const PITCH = radians(48);
const WIDE_SCREEN = 16 / 9;
/** Half the lens angle across a 16:9 screen, as a tangent. */
const LENS = Math.tan(radians(30 / 2));

/** Metres of lane across a 16:9 screen. Home is the closest that fits every row of build plots between the panels. */
export const WIDTH = { home: 48, near: 24, far: 64 } as const;
/** The view's middle, a little beyond the lane's, because the buildings there are tall. */
export const HOME_Z = -1.5;
const ZOOM_STEP = 1.1;

/** Screen widths crossed in a second of scrolling. */
const SCROLL_SPEED = 1.1;
const MAX_TURN = radians(45);
/** Time constants: about two thirds of a change happens in this many seconds. */
const EASE = { scroll: 0.04, zoom: 0.07, turn: 0.1, watch: 1.2 };

/** Metres of ground that may show past the field's ends and far edge. */
const MARGIN = { x: 12, far: 10 };
/** Share of the lower half of the screen that may show past the near edge, to clear the panels there. */
const PANELS = 0.25;

const clamp = (value: number, min: number, max: number): number =>
  min > max ? (min + max) / 2 : Math.min(max, Math.max(min, value));
/** How much of the way to go this frame. The same at any frame rate. */
const ease = (dt: number, seconds: number): number => 1 - Math.exp(-dt / seconds);

/** Decides where the camera is, from what the player asks for. The angle down never changes. */
export class Rig {
  private x = 0;
  private z = HOME_Z;
  private width: number = WIDTH.home;
  private wantedWidth: number = WIDTH.home;
  private turn = 0;
  private scroll = { x: 0, z: 0 };
  private shown = { x: 0, side: 0 };

  /** Cuts to the opening view of a match. */
  open(x: number): void {
    this.x = x;
    this.z = HOME_Z;
    this.width = this.wantedWidth = WIDTH.home;
    this.scroll = { x: 0, z: 0 };
  }

  /** Drifts along the lane, for watching a match nobody here plays. */
  drift(x: number, dt: number): void {
    this.x += (x - this.x) * ease(dt, EASE.watch);
  }

  update(dt: number, input: CameraInput, screen: { width: number; height: number }): CameraView {
    const aspect = screen.width / Math.max(1, screen.height) || WIDE_SCREEN;
    this.zoom(dt, input);
    this.turn += (input.rotate * MAX_TURN - this.turn) * ease(dt, EASE.turn);
    if (input.lookAt) {
      this.x = input.lookAt.x;
      this.z = input.lookAt.z;
    }
    this.move(dt, input, screen, aspect);

    const at = this.inBounds(aspect);
    this.shown = { x: at.x, side: reach(this.width, aspect).side };
    const distance = this.width / 2 / LENS;
    const back = distance * Math.cos(PITCH);
    return {
      eye: [at.x + back * Math.sin(this.turn), distance * Math.sin(PITCH), at.z + back * Math.cos(this.turn)],
      target: [at.x, 0, at.z],
      fovY: 2 * Math.atan(lensUp(aspect)),
    };
  }

  /** Whether this part of the lane was on screen last. */
  sees(x: number): boolean {
    return Math.abs(x - this.shown.x) < this.shown.side;
  }

  private zoom(dt: number, input: CameraInput): void {
    if (input.reset) this.wantedWidth = WIDTH.home;
    this.wantedWidth = clamp(this.wantedWidth * ZOOM_STEP ** input.zoom, WIDTH.near, WIDTH.far);
    // Easing the ratio makes every step feel the same size.
    this.width *= (this.wantedWidth / this.width) ** ease(dt, EASE.zoom);
  }

  private move(dt: number, input: CameraInput, screen: { height: number }, aspect: number): void {
    // Two held directions are not faster than one.
    const tooFast = Math.max(1, Math.hypot(input.scrollX, input.scrollZ) / Math.max(Math.abs(input.scrollX), Math.abs(input.scrollZ), 1e-6));
    const speed = (SCROLL_SPEED * this.width) / tooFast;
    this.scroll.x += (input.scrollX * speed - this.scroll.x) * ease(dt, EASE.scroll);
    this.scroll.z += (input.scrollZ * speed - this.scroll.z) * ease(dt, EASE.scroll);

    // The ground in the middle of the screen stays under a dragging pointer.
    const metresPerPixel = (this.width / LENS) * (lensUp(aspect) / Math.max(1, screen.height));
    const across = this.scroll.x * dt - input.dragX * metresPerPixel;
    const nearer = this.scroll.z * dt - (input.dragY * metresPerPixel) / Math.sin(PITCH);
    if (Math.abs(across) + Math.abs(nearer) < 1e-4) return;

    // Starts from what is on screen, so that moving away from an edge responds at once.
    const from = this.inBounds(aspect);
    this.x = from.x + across * Math.cos(this.turn) + nearer * Math.sin(this.turn);
    this.z = from.z + nearer * Math.cos(this.turn) - across * Math.sin(this.turn);
    Object.assign(this, this.inBounds(aspect));
  }

  /** The wanted spot, moved as little as needed to keep the screen on the field. Zooming back in returns to it. */
  private inBounds(aspect: number): { x: number; z: number } {
    const { side, far, near } = reach(this.width, aspect);
    const endX = Math.max(0, FIELD.halfLength + MARGIN.x - side);
    return {
      x: clamp(this.x, -endX, endX),
      z: clamp(this.z, far - FIELD.halfWidth - MARGIN.far, FIELD.halfWidth + (PANELS - 1) * near),
    };
  }
}

/** Half the lens angle up the screen, as a tangent. Wider screens see more lane, and narrower ones keep its width. */
const lensUp = (aspect: number): number => LENS / Math.min(aspect, WIDE_SCREEN);

/** Metres of ground on screen from the middle: to each side, away from the camera and towards it. */
export function reach(width: number, aspect: number): { side: number; far: number; near: number } {
  const distance = width / 2 / LENS;
  const height = distance * Math.sin(PITCH);
  const back = distance * Math.cos(PITCH);
  const half = Math.atan(lensUp(aspect));
  return {
    side: distance * lensUp(aspect) * aspect,
    far: height / Math.tan(PITCH - half) - back,
    near: back - height / Math.tan(PITCH + half),
  };
}
