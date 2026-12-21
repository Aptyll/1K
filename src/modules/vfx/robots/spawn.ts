import type { UnitState, Vec3 } from '@contracts';
import { easeIn, easeOut, span } from '../motion';
import type { EffectPlayer } from '../player';
import { VIOLET, VIOLET_HOT, sizeOf } from './palette';

/** The walls stand by RAISED and start to fall at OPEN. */
const RAISED = 0.12;
const OPEN = 0.45;
const LIFE = 0.65;
const WALLS: readonly { out: Vec3; right: Vec3 }[] = [
  { out: [0, 0, 1], right: [1, 0, 0] },
  { out: [1, 0, 0], right: [0, 0, -1] },
  { out: [0, 0, -1], right: [-1, 0, 0] },
  { out: [-1, 0, 0], right: [0, 0, 1] },
];

/** Assembly: four walls of light fold up round the unit, a line scans down them, and they drop open like a crate. */
export function robotSpawn(player: EffectPlayer, unit: Readonly<UnitState>): void {
  const size = sizeOf(unit);
  const width = 1.6 * size;
  const height = 1.9 * size;
  player.play({
    life: LIFE,
    draw(age, { sprite, unit: find }) {
      const { x, z } = find(unit.id) ?? unit;
      // Gone before the walls lie flat, so they never cover a neighbour.
      const fade = 1 - span(age, OPEN + 0.05, LIFE);
      // 0 is flat on the ground, 1 is upright.
      const standing = age < OPEN ? easeOut(span(age, 0, RAISED)) : 1 - easeIn(span(age, OPEN, LIFE + 0.05));
      const tilt = (standing * Math.PI) / 2;
      const scan = span(age, RAISED, OPEN);
      for (const { out, right } of WALLS) {
        const up: Vec3 = [out[0] * Math.cos(tilt), Math.sin(tilt), out[2] * Math.cos(tilt)];
        const onWall = (along: number): Vec3 => [
          x + (out[0] * width) / 2 + up[0] * along,
          0.06 + up[1] * along,
          z + (out[2] * width) / 2 + up[2] * along,
        ];
        sprite({ shape: 'plate', position: onWall(height / 2), size: [width, height], facing: { right, up }, color: VIOLET, opacity: 0.8 * fade * standing, glow: 0.2, line: 0.09 });
        if (scan > 0 && scan < 1) {
          sprite({ shape: 'plate', position: onWall(height * (1 - scan)), size: [width, 0.18], facing: { right, up }, color: VIOLET_HOT, opacity: 0.9, glow: 0.4, line: 0.1 });
        }
      }
    },
  });
}
