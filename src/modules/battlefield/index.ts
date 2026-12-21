import { FIELD, LAND, borderX, stripCentreX } from '@contracts';
import type { GameModule, Vec3 } from '@contracts';

const NATURE_LAND: Vec3 = [0.3, 0.9, 0.42];

/** The ground, a tint on nature's strips, and the border. Placeholder look. */
export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic([{ visual: 'field-ground', position: [0, 0, 0] }]);
    return {
      frame({ match }) {
        const { border } = match.land;
        // The robot environment draws the robots' strips itself.
        for (let strip = border; strip < LAND.strips; strip++) {
          scene.draw({ visual: 'field-strip', position: [stripCentreX(strip), 0, 0], tint: NATURE_LAND });
        }
        const x = borderX(border);
        for (const z of [-FIELD.halfWidth, FIELD.halfWidth]) scene.draw({ visual: 'field-border-post', position: [x, 0, z] });
        scene.draw({ visual: 'field-border-line', position: [x, 0, 0] });
      },
    };
  },
} satisfies GameModule;
