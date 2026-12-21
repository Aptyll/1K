import type { PoseUnit } from './pose';
import { attackSeconds, firstBlowSeconds, walkSeconds } from './timing';

/** Matches the clips made in tools/art/robot-motion. */
const MARCH_SPEED = 1.55;
const MARCH_PERIOD = 1;
const IDLE_PERIOD = 3.6;
const ATTACK = { length: 1.2, contact: 0.5 };
const FLINCH_SECONDS = 0.28;

/** Robots move in steps: upright, exact, and still between moves. */
export const poseRobot: PoseUnit = ({ state }, memory) => {
  // A blow rocks the machine back at once, and it steadies without a wobble.
  const flinch = Math.max(0, 1 - memory.sinceHit / FLINCH_SECONDS) ** 2 * -0.12;
  if (state.action === 'move') {
    const seconds = walkSeconds(memory.distance, MARCH_SPEED) + memory.seed * MARCH_PERIOD;
    return { clip: 'move', seconds: seconds % MARCH_PERIOD, lean: flinch };
  }
  if (state.action !== 'attack') return { clip: 'idle', seconds: (memory.age + memory.seed * IDLE_PERIOD) % IDLE_PERIOD, lean: flinch };
  if (memory.sinceAttack > memory.sinceAction) {
    return { clip: 'attack', seconds: firstBlowSeconds(ATTACK, memory.sinceAction), lean: flinch };
  }
  const seconds = attackSeconds(ATTACK, memory.sinceAttack, memory.attackInterval);
  // The attack clip starts in the ready stance, so its first frame is the wait between blows.
  return { clip: 'attack', seconds: seconds ?? 0, lean: flinch };
};
