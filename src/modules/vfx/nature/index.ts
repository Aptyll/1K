import type { SideEffects } from '../side';
import { mixVec } from '../motion';

/** Placeholder, for the thread "Create nature combat effects" to replace. */
export default {
  attacked(player, { from, to }) {
    player.play({
      life: 0.18,
      draw: (age, paint) => paint.solid({ visual: 'fx-spark', position: mixVec(from, to, age / 0.18) }),
    });
  },
  died(player, unit) {
    player.play({
      life: 0.45,
      draw(age, { solid }) {
        const t = age / 0.45;
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2;
          solid({
            visual: 'fx-spark',
            position: [unit.x + Math.cos(angle) * 2 * t, 0.8 + t, unit.z + Math.sin(angle) * 2 * t],
            scale: 1.4 * (1 - t),
          });
        }
      },
    }, { priority: 'event' });
  },
  spawned() {},
} satisfies SideEffects;
