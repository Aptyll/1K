import { FIELD } from '@contracts';
import type { CameraRig, Controls, GameModule } from '@contracts';

/** Looking down at 48 degrees. */
const PITCH = (48 * Math.PI) / 180;
const FOV = 0.35;
const DEFAULT_DISTANCE = 64;

/** Placeholder: a fixed angle that slides along the lane and zooms, as the player asks through controls. */
function createCamera(canvas: HTMLCanvasElement, { controls }: { controls: Controls }): CameraRig {
  let x = 0;
  let distance = DEFAULT_DISTANCE;

  return {
    update(dt) {
      const input = controls.takeCameraInput();
      if (input.reset) distance = DEFAULT_DISTANCE;
      if (input.lookAt) x = input.lookAt.x;
      distance = Math.min(110, Math.max(24, distance * 1.1 ** input.zoom));
      const metresPerPixel = (2 * distance * Math.tan(FOV / 2)) / canvas.clientHeight;
      x += input.scrollX * distance * 0.7 * dt - input.dragX * metresPerPixel;
      x = Math.min(FIELD.halfLength, Math.max(-FIELD.halfLength, x));
      return { eye: [x, distance * Math.sin(PITCH), distance * Math.cos(PITCH)], target: [x, 0, 0], fovY: FOV };
    },
  };
}

export default { id: 'camera', services: { camera: createCamera } } satisfies GameModule;
