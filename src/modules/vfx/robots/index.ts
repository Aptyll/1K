import type { SideEffects } from '../side';
import { robotAttack, robotDefence } from './attack';
import { robotCoreBlast, robotCoreHit } from './core';
import { robotBuildingLost, robotDeath } from './death';
import { robotSpawn } from './spawn';

export default {
  attacked: robotAttack,
  defended: robotDefence,
  died: robotDeath,
  buildingLost: robotBuildingLost,
  spawned: robotSpawn,
  coreHit: robotCoreHit,
  coreBlast: robotCoreBlast,
} satisfies SideEffects;
