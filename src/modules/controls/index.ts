import type { GameModule } from '@contracts';
import { ControlsService } from './service';

let controls: ControlsService;

export default {
  id: 'controls',
  services: {
    controls: (canvas, { settings }) => (controls = new ControlsService(canvas, settings)),
  },
  start(game) {
    controls.start(game);
    return { matchStarted: () => controls.matchStarted(), frame: (frame) => controls.frame(frame) };
  },
} satisfies GameModule;
