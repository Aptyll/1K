import type { PoseUnit } from './pose';

/** Owned by the thread "Animate nature unit movement and attacks". Placeholder until its motion lands. */
export const poseNature: PoseUnit = ({ state }, memory) =>
  state.action === 'move'
    ? { clip: 'move', seconds: memory.distance / 2 + memory.seed }
    : { clip: 'attack', seconds: Number.isFinite(memory.sinceAttack) ? memory.sinceAttack : 0 };
