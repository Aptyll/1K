import { blastDelay, headingOf } from '@contracts';
import type { GameModule } from '@contracts';
import { Crossfades } from './crossfade';
import { Fallen } from './fallen';
import { Memories } from './memory';
import { poseNature } from './nature';
import { movePlaceholder } from './placeholder';
import { poseRobot } from './robots';

/** Draws every unit in the match, posed by what it is doing, and the ones that have just died. */
export default {
  id: 'animation',
  start: ({ scene, visuals }) => {
    const memories = new Memories();
    const crossfades = new Crossfades();
    const fallen = new Fallen();
    const clipLength = scene.clipLength.bind(scene);
    return {
      matchStarted() {
        memories.clear();
        crossfades.clear();
        fallen.clear();
      },
      frame(frame) {
        memories.update(frame);
        for (const event of frame.events) {
          if (event.type !== 'unit-died') continue;
          const { id, side, x, z } = event.unit;
          fallen.add(event.unit, blastDelay(frame.events, side, x, z), crossfades.last(id));
        }
        crossfades.keep(new Set(frame.units.map(({ state }) => state.id)));
        for (const unit of frame.units) {
          const { state, x, z } = unit;
          const memory = memories.of(unit);
          let pose = (state.side === 'robots' ? poseRobot : poseNature)(unit, memory);
          const visual = visuals.get(state.type);
          if (visual && 'parts' in visual) pose = movePlaceholder(pose, unit, memory);
          const clip = { name: pose.clip, seconds: pose.seconds };
          scene.draw({
            visual: state.type,
            position: [x, pose.lift ?? 0, z],
            heading: headingOf(state.dirX, state.dirZ),
            pitch: pose.lean ?? 0,
            clip,
            clipFrom: crossfades.next(state.id, clip, frame.dt),
          });
        }
        for (const item of fallen.update(frame.dt, clipLength)) scene.draw(item);
      },
    };
  },
} satisfies GameModule;
