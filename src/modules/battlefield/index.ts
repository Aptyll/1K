import type { GameModule } from '@contracts';

export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic([{ visual: 'field-ground', position: [0, 0, 0] }]);
  },
} satisfies GameModule;
