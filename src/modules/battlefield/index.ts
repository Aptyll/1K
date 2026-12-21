import { FIELD, isBridge, stripCentreX } from '@contracts';
import type { GameModule, Vec3 } from '@contracts';
import { frontLineX, slide } from './front-line';

/** Placeholder, until the road and the meadow cover the whole field. */
const ROBOT_LAND: Vec3 = [0.27, 0.33, 0.43];
/** On the curbs. */
const POST_Z = FIELD.laneHalfWidth + 0.5;

/** The gorge under the bridge, and the pair of posts that slides along the road with the front line. */
export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic(['field-ground', 'field-gorge'].map((visual) => ({ visual, position: [0, 0, 0] })));
    let x: number | undefined;
    return {
      matchStarted() {
        x = undefined;
      },
      frame({ match, dt }) {
        for (let strip = 0; strip < match.land.border; strip++) {
          if (isBridge(strip)) continue;
          scene.draw({ visual: 'field-strip', position: [stripCentreX(strip), 0, 0], tint: ROBOT_LAND });
        }
        const goal = frontLineX(match.land);
        x = slide(x ?? goal, goal, dt);
        scene.draw({ visual: 'field-post-far', position: [x, 0, -POST_Z] });
        scene.draw({ visual: 'field-post-near', position: [x, 0, POST_Z] });
      },
    };
  },
} satisfies GameModule;
