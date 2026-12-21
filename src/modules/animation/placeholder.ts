import type { UnitView } from '@contracts';
import type { UnitMemory } from './memory';
import type { Pose } from './pose';

/** Units made of plain shapes have no clips, so the whole shape bobs and lunges instead. */
export function movePlaceholder(pose: Pose, { state }: UnitView, memory: Readonly<UnitMemory>): Pose {
  if (state.action === 'move') {
    const step = Math.abs(Math.sin((memory.distance / 0.8 + memory.seed) * Math.PI));
    return { ...pose, lift: step * 0.12, lean: (pose.lean ?? 0) + 0.08 };
  }
  if (state.action !== 'attack') return pose;
  // Snaps forward as the blow lands, then eases back.
  const lunge = Math.max(0, 1 - memory.sinceAttack / 0.35) ** 2;
  return { ...pose, lean: (pose.lean ?? 0) + 0.3 * lunge };
}
