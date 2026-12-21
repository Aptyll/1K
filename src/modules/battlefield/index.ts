import { FIELD, borderX, stripCentreX } from '@contracts';
import type { GameModule, Vec3 } from '@contracts';

const ROBOT_LAND: Vec3 = [1, 0.62, 0.3];

/** The ground, a tint on each strip for the side that holds it, and the border. Placeholder look. */
export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic([{ visual: 'field-ground', position: [0, 0, 0] }]);
    return {
      frame({ match }) {
        const { border } = match.land;
        // Nature's land has its own ground, from environment-nature.
        for (let strip = 0; strip < border; strip++) {
          scene.draw({ visual: 'field-strip', position: [stripCentreX(strip), 0, 0], tint: ROBOT_LAND });
        }
        const x = borderX(border);
        for (const z of [-FIELD.halfWidth, FIELD.halfWidth]) scene.draw({ visual: 'field-border-post', position: [x, 0, z] });
        scene.draw({ visual: 'field-border-line', position: [x, 0, 0] });
      },
    };
  },
} satisfies GameModule;
