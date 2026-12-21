import { ROAD_POST_Z, roadPostXs } from '@contracts';
import type { GameModule } from '@contracts';
import { capsAt, frontLineX, slide } from './front-line';

/** The posts run on past the field, as far as the camera sees. */
const POSTS = roadPostXs(80);

/** The gorge under the bridge, and the signs of who holds the land: banners at the front line and a cap on each road post. */
export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic([{ visual: 'field-gorge', position: [0, 0, 0] }]);
    let x: number | undefined;
    return {
      matchStarted() {
        x = undefined;
      },
      frame({ match, dt }) {
        const goal = frontLineX(match.land);
        x = slide(x ?? goal, goal, dt);
        scene.draw({ visual: 'field-post-far', position: [x, 0, -ROAD_POST_Z] });
        scene.draw({ visual: 'field-post-near', position: [x, 0, ROAD_POST_Z] });
        scene.draw({ visual: 'field-line', position: [x, 0, 0] });
        for (const post of POSTS) {
          for (const side of capsAt(post, x)) {
            for (const z of [-ROAD_POST_Z, ROAD_POST_Z]) scene.draw({ visual: `field-cap-${side}`, position: [post, 0, z] });
          }
        }
      },
    };
  },
} satisfies GameModule;
