import type { GameModule } from '@contracts';
import { sharedRoad } from './road';

/** The stone road and bridge. They belong to neither side, so they are placed once and never change. */
export default {
  id: 'environment-robots',
  start({ scene }) {
    scene.addStatic(sharedRoad());
    return {};
  },
} satisfies GameModule;
