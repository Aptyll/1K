import type { SideEffects } from '../side';
import { robotAttack } from './attack';
import { robotCoreBlast, robotCoreHit } from './core';
import { robotDeath } from './death';
import { robotSpawn } from './spawn';

export default {
  attacked: robotAttack,
  died: robotDeath,
  spawned: robotSpawn,
  coreHit: robotCoreHit,
  coreBlast: robotCoreBlast,
} satisfies SideEffects;
