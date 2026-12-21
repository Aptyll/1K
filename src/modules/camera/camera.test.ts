import { FIELD } from '@contracts';
import type { CameraInput, CameraView } from '@contracts';
import { describe, expect, it } from 'vitest';
import { HOME_Z, Rig, WIDTH, reach } from './rig';
import { Shake } from './shake';

const FRAME = 1 / 60;
const HD = { width: 1920, height: 1080 };
const still: CameraInput = { scrollX: 0, scrollZ: 0, dragX: 0, dragY: 0, zoom: 0, rotate: 0, reset: false, lookAt: null };

function run(rig: Rig, input: Partial<CameraInput>, seconds: number, screen = HD, fps = 60): CameraView {
  let view = rig.update(0, still, screen);
  for (let i = 0; i < Math.round(seconds * fps); i++) view = rig.update(1 / fps, { ...still, ...input }, screen);
  return view;
}

/** Where the ground is under a point of the screen, from -1 to 1 right and up, by following the ray. */
function ground({ eye, target, fovY }: CameraView, right: number, up: number, aspect = 16 / 9): { x: number; z: number } {
  const [fx, fy, fz] = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const length = Math.hypot(fx, fy, fz);
  const f = [fx / length, fy / length, fz / length] as const;
  const flat = Math.hypot(f[0], f[2]);
  const r = [-f[2] / flat, 0, f[0] / flat] as const;
  const u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]] as const;
  const tan = Math.tan(fovY / 2);
  const ray = [0, 1, 2].map((i) => f[i]! + r[i]! * right * tan * aspect + u[i]! * up * tan);
  const distance = -eye[1] / ray[1]!;
  return { x: eye[0] + ray[0]! * distance, z: eye[2] + ray[2]! * distance };
}

const pitchOf = ({ eye, target }: CameraView): number =>
  (Math.atan2(eye[1], Math.hypot(eye[0] - target[0], eye[2] - target[2])) * 180) / Math.PI;

describe('framing', () => {
  it('matches the art guide: 48 degrees down, through the same lens', () => {
    const view = run(new Rig(), {}, 0);
    expect(pitchOf(view)).toBeCloseTo(48);
    expect((Math.atan(Math.tan(view.fovY / 2) * (16 / 9)) * 360) / Math.PI).toBeCloseTo(30);
  });

  it('knows how much ground is on screen', () => {
    for (const [width, height] of [[1920, 1080], [3440, 1440], [1440, 1080]] as const) {
      const view = run(new Rig(), {}, 0, { width, height });
      const { side, far, near } = reach(WIDTH.home, width / height);
      expect(ground(view, 1, 0, width / height).x).toBeCloseTo(side);
      expect(ground(view, 0, 1).z).toBeCloseTo(view.target[2] - far);
      expect(ground(view, 0, -1).z).toBeCloseTo(view.target[2] + near);
    }
  });

  it('fits every row of build plots between the top bar and the building panel', () => {
    const view = run(new Rig(), {}, 0);
    // At 1080p the bar ends 80 pixels down, and the panel starts 124 pixels up.
    expect(ground(view, 0, 1 - 160 / 1080).z).toBeLessThan(-17.5);
    expect(ground(view, 0, -1 + 248 / 1080).z).toBeGreaterThan(11);
  });

  it('never shows less lane on a narrow screen, and shows more on a wide one', () => {
    expect(reach(WIDTH.home, 4 / 3).side).toBeCloseTo(WIDTH.home / 2);
    expect(reach(WIDTH.home, 21 / 9).side).toBeGreaterThan(WIDTH.home * 0.6);
  });
});

describe('zoom', () => {
  it('stops at both limits without changing the angle', () => {
    const rig = new Rig();
    const across = (view: CameraView) => ground(view, 1, 0).x - ground(view, -1, 0).x;
    const near = run(rig, { zoom: -3 }, 1);
    expect(across(near)).toBeCloseTo(WIDTH.near, 1);
    expect(pitchOf(near)).toBeCloseTo(48);
    expect(across(run(rig, { zoom: 3 }, 1))).toBeCloseTo(WIDTH.far, 1);
    expect(across(run(rig, { reset: true }, 1))).toBeCloseTo(WIDTH.home, 1);
  });

  it('returns to the same spot after zooming out at the edge of the field', () => {
    const rig = new Rig();
    rig.open(-50);
    const before = run(rig, {}, 0);
    expect(run(rig, { zoom: 3 }, 1).target[0]).toBeGreaterThan(-50);
    const after = run(rig, { reset: true }, 1);
    after.target.forEach((value, i) => expect(value).toBeCloseTo(before.target[i]!, 1));
  });
});

describe('moving', () => {
  it('scrolls the same distance at any frame rate', () => {
    const at = (fps: number) => run(new Rig(), { scrollX: 1 }, 0.5, HD, fps).target[0];
    expect(at(30)).toBeGreaterThan(15);
    expect(Math.abs(at(144) - at(30))).toBeLessThan(1);
  });

  it('stops soon after the pointer leaves the edge', () => {
    const rig = new Rig();
    const { target } = run(rig, { scrollX: 1 }, 0.4);
    expect(run(rig, {}, 1).target[0] - target[0]).toBeLessThan(2.5);
  });

  it('is no faster diagonally', () => {
    const straight = run(new Rig(), { scrollX: 1 }, 0.1).target;
    const diagonal = run(new Rig(), { scrollX: 1, scrollZ: 1 }, 0.1).target;
    expect(Math.hypot(diagonal[0], diagonal[2] - HOME_Z)).toBeCloseTo(straight[0]);
  });

  it('keeps the ground under a dragging pointer, also when turned', () => {
    for (const rotate of [0, 1] as const) {
      const rig = new Rig();
      const before = run(rig, { rotate }, 2);
      const grabbed = ground(before, 0, 0);
      const after = rig.update(FRAME, { ...still, rotate, dragX: 48, dragY: 27 }, HD);
      const now = ground(after, 48 / 960, -27 / 540);
      expect(now.x).toBeCloseTo(grabbed.x, 0);
      expect(now.z).toBeCloseTo(grabbed.z, 0);
    }
  });

  it('jumps straight to a point, and moves away from an edge at once', () => {
    const rig = new Rig();
    expect(rig.update(FRAME, { ...still, lookAt: { x: 30, z: 0 } }, HD).target).toEqual([30, 0, 0]);
    const edge = rig.update(FRAME, { ...still, lookAt: { x: 500, z: 0 } }, HD).target[0];
    expect(rig.update(FRAME, { ...still, dragX: 100 }, HD).target[0]).toBeLessThan(edge - 1);
  });

  it('shows a base near the middle, and never leaves the field', () => {
    for (const screen of [HD, { width: 3440, height: 1440 }, { width: 5120, height: 1440 }, { width: 1024, height: 768 }]) {
      for (const zoom of [-3, 0, 3]) {
        const rig = new Rig();
        run(rig, { zoom }, 1, screen);
        const { target } = run(rig, { scrollX: 1, scrollZ: 1 }, 5, screen);
        const { side } = reach(zoom < 0 ? WIDTH.near : zoom ? WIDTH.far : WIDTH.home, screen.width / screen.height);
        expect(target[0] + side).toBeLessThan(Math.max(FIELD.halfLength + 12.1, side + 0.1));
        expect(Math.abs(target[2])).toBeLessThan(FIELD.halfWidth);
      }
    }
    expect(new Rig().update(0, { ...still, lookAt: { x: FIELD.baseX, z: 0 } }, HD).target[0]).toBeGreaterThan(FIELD.baseX - 5);
  });

  it('turns while a key is held, and turns back', () => {
    const rig = new Rig();
    expect(run(rig, { rotate: 1 }, 1).eye[0]).toBeGreaterThan(20);
    expect(run(rig, {}, 1.5).eye[0]).toBeCloseTo(0, 1);
  });
});

describe('shake', () => {
  const view: CameraView = { eye: [0, 55, 50], target: [0, 0, 0], fovY: 0.3 };

  it('is small, does not build up, and ends', () => {
    const shake = new Shake();
    let furthest = 0;
    for (let i = 0; i < 300; i++) {
      shake.hit(1);
      const { target } = shake.apply(view, FRAME);
      furthest = Math.max(furthest, Math.hypot(target[0], target[2]));
    }
    expect(furthest).toBeGreaterThan(0.05);
    expect(furthest).toBeLessThan(0.3);
    for (let i = 0; i < 60; i++) shake.apply(view, FRAME);
    expect(shake.apply(view, FRAME)).toEqual(view);
  });
});
