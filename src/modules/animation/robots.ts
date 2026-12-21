import type { PoseUnit } from './pose';
import { attackSeconds, firstBlowSeconds, walkSeconds } from './timing';

/** Matches the clips made in tools/art/robot-motion. */
const TANK = { speed: 1.55, period: 1, idle: 3.6, attack: { length: 1.2, contact: 0.5 } };
const RUNNER = { speed: 4.6, period: 0.5, idle: 2.4, attack: { length: 0.8, contact: 0.32 } };
const FLINCH_SECONDS = 0.28;

/** Robots move in steps: upright, exact, and still between moves. */
export const poseRobot: PoseUnit = ({ state }, memory) => {
  const { speed, period, idle, attack } = state.role === 'runner' ? RUNNER : TANK;
  // A blow rocks the machine back at once, and it steadies without a wobble.
  const flinch = Math.max(0, 1 - memory.sinceHit / FLINCH_SECONDS) ** 2 * -0.12;
  if (state.action === 'move') {
    const seconds = walkSeconds(memory.distance, speed) + memory.seed * period;
    return { clip: 'move', seconds: seconds % period, lean: flinch };
  }
  if (state.action !== 'attack') return { clip: 'idle', seconds: (memory.age + memory.seed * idle) % idle, lean: flinch };
  if (memory.sinceAttack > memory.sinceAction) {
    return { clip: 'attack', seconds: firstBlowSeconds(attack, memory.sinceAction), lean: flinch };
  }
  const seconds = attackSeconds(attack, memory.sinceAttack, memory.attackInterval);
  // The attack clip starts in the ready stance, so its first frame is the wait between blows.
  return { clip: 'attack', seconds: seconds ?? 0, lean: flinch };
};
