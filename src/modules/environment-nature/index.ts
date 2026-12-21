import type { GameModule } from '@contracts';
import { LAND_ITEMS } from './land';

export default {
  id: 'environment-nature',
  start({ scene }) {
    scene.addStatic(LAND_ITEMS);
    return {};
  },
} satisfies GameModule;
