import { FIELD, borderX, isBridge, stripCentreX } from '@contracts';
import type { GameModule, Vec3 } from '@contracts';

const ROBOT_LAND: Vec3 = [0.27, 0.33, 0.43];

/** The ground, the gorge, a tint on the robots' strips, and the border. The border is a placeholder. */
export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic(['field-ground', 'field-gorge'].map((visual) => ({ visual, position: [0, 0, 0] })));
    return {
      frame({ match }) {
        const { border } = match.land;
        // Nature's land has its own ground, from environment-nature.
        for (let strip = 0; strip < border; strip++) {
          if (isBridge(strip)) continue;
          scene.draw({ visual: 'field-strip', position: [stripCentreX(strip), 0, 0], tint: ROBOT_LAND });
        }
        const x = borderX(border);
        for (const z of [-FIELD.halfWidth, FIELD.halfWidth]) scene.draw({ visual: 'field-border-post', position: [x, 0, z] });
        scene.draw({ visual: 'field-border-line', position: [x, 0, 0] });
      },
    };
  },
} satisfies GameModule;
