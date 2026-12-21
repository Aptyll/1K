import { LAND } from '@contracts';
import type { GameModule } from '@contracts';
import { robotLand } from './land';

export default {
  id: 'environment-robots',
  start({ scene }) {
    let border = LAND.strips / 2;
    let remove = scene.addStatic(robotLand(border));
    return {
      frame({ match }) {
        if (match.land.border === border) return;
        border = match.land.border;
        remove();
        remove = scene.addStatic(robotLand(border));
      },
    };
  },
} satisfies GameModule;
