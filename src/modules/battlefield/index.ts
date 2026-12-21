import { FIELD } from '@contracts';
import type { GameModule } from '@contracts';
import { frontLineX, slide } from './front-line';

/** On the curbs, in line with the road's own posts. */
const POST_Z = FIELD.laneHalfWidth + 0.95;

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
        const goal = frontLineX(match.land);
        x = slide(x ?? goal, goal, dt);
        scene.draw({ visual: 'field-post-far', position: [x, 0, -POST_Z] });
        scene.draw({ visual: 'field-post-near', position: [x, 0, POST_Z] });
      },
    };
  },
} satisfies GameModule;
