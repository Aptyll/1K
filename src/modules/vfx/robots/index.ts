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
      player.after(0.7, () => shield.hit(enemy));
      player.after(1.05, () => shield.hit(enemy));
      player.after(1.5, shield.break);
    },
  },
} satisfies SideEffects;
