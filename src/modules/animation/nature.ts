import type { PoseUnit } from './pose';

/** Owned by the thread "Animate nature unit movement and attacks". Placeholder until its motion lands. */
export const poseNature: PoseUnit = ({ state }, memory) => {
  if (state.action === 'move') return { clip: 'move', seconds: memory.distance / 2 + memory.seed };
  if (state.action === 'attack') return { clip: 'attack', seconds: Number.isFinite(memory.sinceAttack) ? memory.sinceAttack : 0 };
  return { clip: 'idle', seconds: memory.age + memory.seed };
};
