import type { UnitState, Vec3 } from '@contracts';
import { easeIn, easeOut, mix, snapIn, span } from '../motion';
import type { EffectPlayer } from '../player';
import { AMBER, HOT } from './palette';

/** The walls stand by RAISED, start to fall at OPEN and lie flat at FLAT. */
const RAISED = 0.13;
const OPEN = 0.5;
const FLAT = 0.68;
const LIFE = 0.85;
const WIDTH = 1.8;
const HEIGHT = 2.1;
const WALLS: readonly { out: Vec3; right: Vec3 }[] = [
  { out: [0, 0, 1], right: [1, 0, 0] },
  { out: [1, 0, 0], right: [0, 0, -1] },
  { out: [0, 0, -1], right: [-1, 0, 0] },
  { out: [-1, 0, 0], right: [0, 0, 1] },
];

/** Delivery: four walls of light fold up round the unit, a line scans down them, and they drop open like a crate. */
export function robotSpawn(player: EffectPlayer, unit: Readonly<UnitState>): void {
  player.play({
    life: LIFE,
    draw(age, { sprite, unit: find }) {
      const { x, z } = find(unit.id) ?? unit;
      const fade = 1 - span(age, FLAT - 0.06, LIFE);

      const pad = mix(3.2, WIDTH + 0.35, snapIn(span(age, 0, 0.16)));
      sprite({ shape: 'brackets', position: [x, 0.05, z], size: [pad, pad], facing: 'ground', color: AMBER, opacity: fade, glow: 0.2, line: 0.13, portion: 0.55 });

      // 0 is flat on the ground, 1 is upright.
      const standing = age < OPEN ? easeOut(span(age, 0, RAISED)) : 1 - easeIn(span(age, OPEN, FLAT));
      const tilt = (standing * Math.PI) / 2;
      const scan = span(age, RAISED, OPEN - 0.04);
      for (const { out, right } of WALLS) {
        const up: Vec3 = [out[0] * Math.cos(tilt), Math.sin(tilt), out[2] * Math.cos(tilt)];
        const onWall = (height: number): Vec3 => [
          x + (out[0] * WIDTH) / 2 + up[0] * height,
          0.06 + up[1] * height,
          z + (out[2] * WIDTH) / 2 + up[2] * height,
        ];
        sprite({ shape: 'plate', position: onWall(HEIGHT / 2), size: [WIDTH, HEIGHT], facing: { right, up }, color: AMBER, opacity: 0.8 * fade, glow: 0.15, line: 0.1 });
        if (scan > 0 && scan < 1) {
          sprite({ shape: 'plate', position: onWall(HEIGHT * (1 - scan)), size: [WIDTH, 0.2], facing: { right, up }, color: HOT, opacity: 0.9, glow: 0.4, line: 0.1 });
        }
      }

      const flash = 1 - span(age, OPEN, OPEN + 0.14);
      if (age >= OPEN && flash > 0) {
        sprite({ shape: 'glow', position: [x, 1.1, z], size: [2.6, 2.6], color: HOT, rim: AMBER, opacity: 0.7 * flash, glow: 0.7, lift: 1 });
      }
    },
  }, { priority: 'event' });
}
