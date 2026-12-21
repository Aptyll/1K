import { FIELD } from '@contracts';
import type { CameraRig, GameModule } from '@contracts';

/** Looking down at 48 degrees. */
const PITCH = (48 * Math.PI) / 180;

/** Placeholder: a fixed angle that slides along the lane (left and right arrows) and zooms (wheel). */
function createCamera(canvas: HTMLCanvasElement): CameraRig {
  const held = new Set<string>();
  let x = 0;
  // Shows about 40 m of lane on a 16:9 screen.
  let distance = 64;
  window.addEventListener('keydown', (event) => held.add(event.code));
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    distance = Math.min(110, Math.max(24, distance * Math.exp(event.deltaY * 0.001)));
  }, { passive: false });

  return {
    update(dt) {
      const right = held.has('ArrowRight') ? 1 : 0;
      const left = held.has('ArrowLeft') ? 1 : 0;
      x = Math.min(FIELD.halfLength, Math.max(-FIELD.halfLength, x + (right - left) * distance * 0.7 * dt));
      return { eye: [x, distance * Math.sin(PITCH), distance * Math.cos(PITCH)], target: [x, 0, 0], fovY: 0.35 };
    },
  };
}

export default { id: 'camera', services: { camera: createCamera } } satisfies GameModule;
