import { FIELD } from '@contracts';
import type { DrawItem, GameModule } from '@contracts';

/** Placeholder: two rows of props beyond the battlefield, on this side's half. */
const props: DrawItem[] = [];
for (let i = 0; i < 8; i++) {
  const x = -(4 + i * 7);
  props.push({ visual: 'robot-pylon', position: [x, 0, -(FIELD.halfWidth + 4 + (i % 3) * 2)] });
  props.push({ visual: 'robot-pylon', position: [x, 0, FIELD.halfWidth + 3 + (i % 2) * 2], scale: 0.7 });
}

export default {
  id: 'environment-robots',
  start({ scene }) {
    scene.addStatic(props);
  },
} satisfies GameModule;
