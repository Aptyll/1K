import { BLAST, waveReach } from '@contracts';
import type { Vec3 } from '@contracts';
import { add, easeIn, mix, mixVec, span, tossed, towards } from '../motion';
import type { EffectPlayer, Paint } from '../player';
import type { Blast, Core } from '../side';
import { AMBER, AMBER_HOT, VIOLET, VIOLET_HOT } from './palette';

/** Height of the captive sun above the core's origin. */
const SUN = 3.02;
const SIDES = 8;
const HALF_SIDE = Math.tan(Math.PI / SIDES);

/** The way out of each side of an octagon, and along it. */
const OCTAGON = Array.from({ length: SIDES }, (_, i) => {
  const angle = (i / SIDES) * Math.PI * 2;
  return { out: [Math.cos(angle), 0, Math.sin(angle)] as Vec3, along: [-Math.sin(angle), 0, Math.cos(angle)] as Vec3 };
});

/** The shields are tall slabs that lean outwards on the backs of the core's arms. These numbers follow the table in the bases module's README. */
const SHIELD = { radius: 2.05, height: 2.8, width: 1.7, tall: 3.9 };
/** The core stands turned by this heading, so that the camera sees its sun. */
const TURN = 0.4;
const HIT_LIFE = 0.3;

/** The direction, on the ground, of the shield that breaks when `shieldsLeft` remain afterwards: right, back, then left. */
const shieldAngle = (shieldsLeft: number): number => -TURN - ((2 - shieldsLeft) * Math.PI) / 2;

/** Lights the face of one shield. */
function lightShield(sprite: Paint['sprite'], { x, z }: Core, angle: number, strength: number): void {
  const out: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
  sprite({
    shape: 'plate',
    position: [x + out[0] * SHIELD.radius, SHIELD.height, z + out[2] * SHIELD.radius],
    size: [SHIELD.width, SHIELD.tall],
    facing: { right: [-out[2], 0, out[0]], up: [0, 1, 0] },
    color: mixVec(VIOLET, VIOLET_HOT, strength * strength),
    opacity: strength,
    glow: 0.4,
    line: 0.12,
    lift: 1.2,
  });
}

/** The shield that will break next lights up. */
export function robotCoreHit(player: EffectPlayer, core: Core, shields: number): void {
  const angle = shieldAngle(Math.max(0, shields - 1));
  player.play({
    life: HIT_LIFE,
    draw: (age, { sprite }) => lightShield(sprite, core, angle, 1 - age / HIT_LIFE),
  });
}

const { gather: GATHER, wave: WAVE } = BLAST;
/** Losing the core destroys nobody else, so that last wave stays close. */
const LAST_RADIUS = 9;

/** The biggest moment in a match: the sun pulls light in, flares, and one straight-edged wall clears the lane. */
export function robotCoreBlast(player: EffectPlayer, core: Core, { radius: full, shieldsLeft }: Blast): void {
  const radius = shieldsLeft > 0 ? full : LAST_RADIUS;
  const { x, z } = core;
  const broken = shieldAngle(shieldsLeft);
  const sun: Vec3 = [x, SUN, z];
  const rays = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2 + player.random(-0.15, 0.15);
    return { from: add(sun, [Math.cos(angle) * 6, player.random(-2.6, 3), Math.sin(angle) * 6]), start: player.random(0, 0.08) };
  });
  const shards = Array.from({ length: 14 }, () => {
    const angle = broken + player.random(-1, 1);
    const speed = player.random(5, 13);
    return {
      from: [x + Math.cos(angle) * SHIELD.radius, SHIELD.height + player.random(-1.7, 1.7), z + Math.sin(angle) * SHIELD.radius] as Vec3,
      velocity: [Math.cos(angle) * speed, player.random(2, 8), Math.sin(angle) * speed] as Vec3,
      spin: player.random(-9, 9),
      scale: player.random(1, 2),
    };
  });

  player.play({
    life: GATHER,
    draw(age, { sprite }) {
      const t = age / GATHER;
      for (const { from, start } of rays) {
        const near = easeIn(span(age, start, GATHER));
        const head = mixVec(from, sun, near);
        sprite({ shape: 'streak', position: head, size: [mix(0.6, 2.4, near), 0.2], facing: { along: towards(from, sun) }, color: AMBER_HOT, rim: AMBER, opacity: span(age, start, start + 0.06), glow: 0.3, lift: 1 });
      }
      lightShield(sprite, core, broken, mix(0.4, 1, t));
      sprite({ shape: 'glow', position: sun, size: [mix(3, 6, t), mix(3, 6, t)], color: AMBER_HOT, rim: AMBER, opacity: t, glow: 0.6, lift: 3 });
    },
  }, { priority: 'event' });

  player.after(GATHER, () => player.play({
    life: 1,
    draw(age, { sprite, solid }) {
      const flash = 1 - span(age, 0, 0.22);
      if (flash > 0) {
        sprite({ shape: 'glow', position: sun, size: [14, 14], color: AMBER_HOT, rim: AMBER, opacity: flash, glow: 0.5, lift: 4 });
        for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          sprite({ shape: 'spike', position: sun, size: [turn % Math.PI ? 9 : 22, 1.4 * flash], turn, color: AMBER_HOT, rim: AMBER, opacity: flash, glow: 0.3, lift: 4 });
        }
      }
      const t = age / WAVE;
      if (t < 1) {
        const reach = waveReach(age, radius);
        const width = 2 * reach * HALF_SIDE;
        const fade = 1 - easeIn(t);
        const height = mix(2.2, 0.8, t);
        for (const { out, along } of OCTAGON) {
          const edge: Vec3 = [x + out[0] * reach, 0, z + out[2] * reach];
          sprite({ shape: 'band', position: add(edge, [0, height / 2, 0]), size: [width, height], facing: { right: along, up: [0, -1, 0] }, color: AMBER_HOT, rim: AMBER, opacity: fade, glow: 0.4 });
          // A little lit paving behind the wall, thin enough that the units it destroys stay visible. It narrows inwards, so that the eight strips meet without a gap.
          const depth = Math.min(2.5, reach * 0.6);
          const inner = reach - depth / 2;
          sprite({ shape: 'band', position: [x + out[0] * inner, 0.05, z + out[2] * inner], size: [width, depth], facing: { right: along, up: out }, color: AMBER_HOT, rim: AMBER, opacity: fade * 0.9, glow: 0.3, portion: 1 - depth / reach });
        }
      }
      for (const { from, velocity, spin, scale } of shards) {
        const { position } = tossed(from, velocity, age, 0.1);
        solid({ visual: 'fx-robot-panel', position, heading: spin, pitch: spin * age, roll: spin * age * 0.7, scale: scale * (1 - span(age, 0.65, 1)) });
      }
    },
  }, { priority: 'event' }));
}
