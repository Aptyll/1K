import { FIELD, borderX } from '@contracts';
import type { GameModule } from '@contracts';

/** The ground beyond the yards, and the border. Each environment module draws the strips its side holds. Placeholder look. */
export default {
  id: 'battlefield',
  start({ scene }) {
    scene.addStatic([{ visual: 'field-ground', position: [0, 0, 0] }]);
    return {
      frame({ match }) {
        const x = borderX(match.land.border);
        for (const z of [-FIELD.halfWidth, FIELD.halfWidth]) scene.draw({ visual: 'field-border-post', position: [x, 0, z] });
        scene.draw({ visual: 'field-border-line', position: [x, 0, 0] });
      },
    };
  },
} satisfies GameModule;
