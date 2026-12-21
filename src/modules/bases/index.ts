import { FIELD, plotPosition, headingOf, sideSign } from '@contracts';
import type { GameModule, Side } from '@contracts';

const BASES: Record<Side, string> = { robots: 'robot-base', nature: 'nature-base' };
/** Everything a side builds faces the enemy. */
const facingEnemy = (side: Side): number => headingOf(-sideSign(side), 0);

/** Draws both bases and every building in the match. */
export default {
  id: 'bases',
  start({ scene }) {
    scene.addStatic(
      (['robots', 'nature'] as const).map((side) => ({
        visual: BASES[side],
        position: [sideSign(side) * FIELD.baseX, 0, 0],
        heading: facingEnemy(side),
      })),
    );
    return {
      frame({ match }) {
        for (const { type, side, plot, level } of match.buildings) {
          const { x, z } = plotPosition(plot);
          scene.draw({ visual: type, position: [x, 0, z], heading: facingEnemy(side), scale: 0.8 + level * 0.1 });
        }
      },
    };
  },
} satisfies GameModule;
