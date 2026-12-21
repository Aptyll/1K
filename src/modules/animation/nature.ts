import type { PoseUnit } from './pose';
import { attackSeconds, walkSeconds } from './timing';

/**
 * Lengths and moments of the clips made in tools/art/nature-motion, for a creature whose chest is 1.5 m
 * high. rig.py writes the exact numbers for each model.
 */
const STRIDE = 1.75;
const MARCH_PERIOD = 1;
const IDLE_PERIOD = 3;
const ATTACK = { length: 1.4, contact: 0.5 };

/** Nature gives way to a blow and springs back past upright, where a robot would stop dead. */
const recoil = (sinceHit: number): number =>
  sinceHit < 1 ? -0.2 * Math.exp(-7 * sinceHit) * Math.sin(13 * sinceHit) : 0;

export const poseNature: PoseUnit = ({ state }, memory) => {
  const lean = recoil(memory.sinceHit);
  if (state.action === 'move') {
    const seconds = walkSeconds(memory.distance, STRIDE / MARCH_PERIOD) + memory.seed * MARCH_PERIOD;
    return { clip: 'move', seconds: seconds % MARCH_PERIOD, lean };
  }
  if (state.action !== 'attack') return { clip: 'idle', seconds: (memory.age + memory.seed * IDLE_PERIOD) % IDLE_PERIOD, lean };
  const seconds = attackSeconds(ATTACK, memory.sinceAttack, memory.attackInterval);
  if (seconds !== null) return { clip: 'attack', seconds, lean };
  // The attack ends on the first frame of the idle clip, so breathing starts from there.
  const rested = memory.sinceAttack - (ATTACK.length - ATTACK.contact);
  return { clip: 'idle', seconds: rested % IDLE_PERIOD, lean };
};
