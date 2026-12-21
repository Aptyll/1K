import { headingOf } from '@contracts';
import type { GameModule } from '@contracts';
import { Memories } from './memory';
import { poseNature } from './nature';
import { movePlaceholder } from './placeholder';
import { poseRobot } from './robots';

/** Draws every unit in the match, posed by what it is doing. */
export default {
  id: 'animation',
  start: ({ scene, visuals }) => {
    const memories = new Memories();
    return {
      matchStarted: () => memories.clear(),
      frame(frame) {
        memories.update(frame);
        for (const unit of frame.units) {
          const { state, x, z } = unit;
          const memory = memories.of(unit);
          let pose = (state.side === 'robots' ? poseRobot : poseNature)(unit, memory);
          const visual = visuals.get(state.type);
          if (visual && 'parts' in visual) pose = movePlaceholder(pose, unit, memory);
          scene.draw({
            visual: state.type,
            position: [x, pose.lift ?? 0, z],
            heading: headingOf(state.dirX, state.dirZ),
            pitch: pose.lean ?? 0,
            clip: { name: pose.clip, seconds: pose.seconds },
          });
        }
      },
    };
  },
} satisfies GameModule;
