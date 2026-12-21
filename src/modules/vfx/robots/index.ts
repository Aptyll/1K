import type { SideEffects } from '../side';
import { robotAttack } from './attack';
import { robotDeath } from './death';
import { raiseShield } from './shield';
import { robotSpawn } from './spawn';

export default {
  attacked: robotAttack,
  died: robotDeath,
  spawned: robotSpawn,
  previews: {
    // The rules have no shields yet, so this is the only place to see one.
    shield(player, { unit, enemy }) {
      const shield = raiseShield(player, unit.id);
      const at = (delay: number, act: () => void) => player.play({ life: 0.001, draw: act }, { delay, priority: 'event' });
      at(0.7, () => shield.hit(enemy));
      at(1.0, () => shield.hit(enemy));
      at(1.4, () => shield.break());
    },
  },
} satisfies SideEffects;
