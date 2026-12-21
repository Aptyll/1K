import type { PoseUnit } from './pose';
import { attackSeconds, firstBlowSeconds, walkSeconds } from './timing';
import type { AttackClip } from './timing';

interface Clips {
  /** Metres walked in one loop of the march. */
  stride: number;
  march: number;
  idle: number;
  attack: AttackClip;
}

/** Lengths and moments in seconds. rig.py in tools/art/nature-motion prints them for each model. */
const TANK: Clips = { stride: 1.889, march: 0.9, idle: 2.733, attack: { length: 1.267, contact: 0.452 } };
const CLIPS: Readonly<Record<string, Clips>> = {
  'nature-tank': TANK,
  'nature-giant': { stride: 2.396, march: 1.167, idle: 3.5, attack: { length: 1.633, contact: 0.583 } },
  // Its contact is the moment the burr leaves the tail.
  'nature-shooter': { stride: 1.413, march: 0.567, idle: 2.6, attack: { length: 1.2, contact: 0.467 } },
  'nature-runner': { stride: 2.173, march: 0.467, idle: 2.3, attack: { length: 0.867, contact: 0.367 } },
};

/** Nature gives way to a blow and springs back past upright, where a robot would stop dead. */
const recoil = (sinceHit: number): number =>
  sinceHit < 1 ? -0.2 * Math.exp(-7 * sinceHit) * Math.sin(13 * sinceHit) : 0;

export const poseNature: PoseUnit = ({ state }, memory) => {
  const { stride, march, idle, attack } = CLIPS[state.type] ?? TANK;
  const lean = recoil(memory.sinceHit);
  if (state.action === 'move') {
    const seconds = walkSeconds(memory.distance, stride / march) + memory.seed * march;
    return { clip: 'move', seconds: seconds % march, lean };
  }
  if (state.action !== 'attack') return { clip: 'idle', seconds: (memory.age + memory.seed * idle) % idle, lean };
  if (memory.sinceAttack > memory.sinceAction) {
    return { clip: 'attack', seconds: firstBlowSeconds(attack, memory.sinceAction), lean };
  }
  const seconds = attackSeconds(attack, memory.sinceAttack, memory.attackInterval);
  if (seconds !== null) return { clip: 'attack', seconds, lean };
  // The attack ends on the first frame of the idle clip, so breathing starts from there.
  const rested = memory.sinceAttack - (attack.length - attack.contact);
  return { clip: 'idle', seconds: rested % idle, lean };
};
