import type { SideEffects } from '../side';
import { robotAttack, robotDefence } from './attack';
import { robotCoreBlast, robotCoreHit } from './core';
import { robotDeath } from './death';
import { robotSpawn } from './spawn';

export default {
  attacked: robotAttack,
  defended: robotDefence,
  died: robotDeath,
  spawned: robotSpawn,
  coreHit: robotCoreHit,
  coreBlast: robotCoreBlast,
} satisfies SideEffects;
