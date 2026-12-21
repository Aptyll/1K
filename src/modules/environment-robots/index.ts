import { FIELD } from '@contracts';
import type { DrawItem, GameModule } from '@contracts';

/** Placeholder: a row of props in each yard, on this side's half. */
const props: DrawItem[] = [];
for (let i = 0; i < 8; i++) {
  const x = -(4 + i * 7);
  props.push({ visual: 'robot-pylon', position: [x, 0, -(FIELD.halfWidth - 1 - (i % 3))] });
  props.push({ visual: 'robot-pylon', position: [x, 0, FIELD.halfWidth - 3 - (i % 2)], scale: 0.2 });
}

export default {
  id: 'environment-robots',
  start({ scene }) {
    scene.addStatic(props);
  },
} satisfies GameModule;
