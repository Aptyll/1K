import type { GameModule } from '@contracts';
import { natureLand } from './land';

export default {
  id: 'environment-nature',
  start({ scene }) {
    let shown = -1;
    let clear = () => {};
    return {
      frame({ match }) {
        if (match.land.border === shown) return;
        shown = match.land.border;
        clear();
        clear = scene.addStatic(natureLand(shown));
      },
    };
  },
} satisfies GameModule;
