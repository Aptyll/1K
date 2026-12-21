import { headingOf } from '@contracts';
import type { GameModule } from '@contracts';

/** Draws every unit in the match. Placeholder motion: bob while moving, lunge while attacking. */
export default {
  id: 'animation',
  start: ({ scene }) => ({
    frame({ time, units }) {
      for (const { state, x, z } of units) {
        // Offset by id, so that a crowd does not move in step.
        const seconds = time + state.id * 0.37;
        const moving = state.action === 'move';
        scene.draw({
          visual: state.type,
          position: [x, moving ? Math.abs(Math.sin(seconds * 9)) * 0.12 : 0, z],
          heading: headingOf(state.dirX, state.dirZ),
          pitch: moving ? 0.08 : Math.max(0, Math.sin(seconds * 8)) * 0.25,
          clip: { name: state.action, seconds },
        });
      }
    },
  }),
} satisfies GameModule;
