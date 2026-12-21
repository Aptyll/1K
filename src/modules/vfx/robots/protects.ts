import { plotPosition } from '@contracts';
import type { BuildingState, Vec3 } from '@contracts';
import { span } from '../motion';
import type { EffectPlayer } from '../player';
import { VIOLET } from './palette';

const LIFE = 1.1;
/** Low, because some buildings are, and a line above the roof looks like a selection box. */
const TALL = 1.9;
/** Half the width and depth of a building, with a little air. */
const [ACROSS, DEEP] = [2.7, 2.1];
/** The camera never sees the back. */
const SIDES: readonly { out: Vec3; right: Vec3; width: number }[] = [
  { out: [0, 0, DEEP], right: [1, 0, 0], width: 2 * ACROSS },
  { out: [ACROSS, 0, 0], right: [0, 0, -1], width: 2 * DEEP },
  { out: [-ACROSS, 0, 0], right: [0, 0, 1], width: 2 * DEEP },
];

/** One thin line of light climbs the building. Faint, because it only explains why nobody attacks here. */
export function robotProtects(player: EffectPlayer, { plot }: Readonly<BuildingState>): void {
  const { x, z } = plotPosition(plot);
  player.play({
    life: LIFE,
    draw(age, { sprite }) {
      const t = age / LIFE;
      const opacity = 0.4 * span(t, 0, 0.2) * (1 - span(t, 0.6, 1));
      for (const { out, right, width } of SIDES) {
        sprite({ shape: 'plate', position: [x + out[0], 0.1 + TALL * t, z + out[2]], size: [width, 0.2], facing: { right, up: [0, 1, 0] }, color: VIOLET, opacity, glow: 0.3, line: 1 });
      }
    },
  }, { priority: 'detail' });
}
