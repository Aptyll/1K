import { FIELD } from '@contracts';
import type { CameraRig, GameModule } from '@contracts';

/** Placeholder: a fixed angle that slides along the lane (A/D or arrows) and zooms (wheel). */
function createCamera(canvas: HTMLCanvasElement): CameraRig {
  const held = new Set<string>();
  let x = 0;
  let distance = 56;
  window.addEventListener('keydown', (event) => held.add(event.code));
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    distance = Math.min(90, Math.max(18, distance * Math.exp(event.deltaY * 0.001)));
  }, { passive: false });

  return {
    update(dt) {
      const right = held.has('KeyD') || held.has('ArrowRight') ? 1 : 0;
      const left = held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0;
      x = Math.min(FIELD.halfLength, Math.max(-FIELD.halfLength, x + (right - left) * distance * dt));
      return { eye: [x, distance * 0.66, distance * 0.75], target: [x, 0, 0], fovY: 0.6 };
    },
  };
}

export default { id: 'camera', services: { camera: createCamera } } satisfies GameModule;
