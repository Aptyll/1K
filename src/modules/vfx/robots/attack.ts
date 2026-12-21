import { headingOf } from '@contracts';
import type { Vec3 } from '@contracts';
import { add, clamp01, distance, easeOut, mix, mixVec, scaled, span, tossed, towards } from '../motion';
import type { EffectPlayer } from '../player';
import { LONGEST_FLIGHT } from '../side';
import type { Attack } from '../side';
import { AMBER, EMBER, HOT, SMOKE } from './palette';

/** Attacks from closer than this are blows. */
const STRIKE_RANGE = 2.8;
/** Attacks from further than this are cannon shots. */
const CANNON_RANGE = 10;
/** Metres per second. The rules apply damage at once, so shots must be quick. */
const BOLT_SPEED = 38;
const CANNON_SPEED = 45;
/** From the middle of the attacker to the end of its weapon. */
const REACH = 0.8;

/** Picks a look from the distance, until units say how they attack. */
export function robotAttack(player: EffectPlayer, { from, to }: Attack): void {
  const range = distance(from, to);
  if (range < STRIKE_RANGE) strike(player, from, to);
  else if (range < CANNON_RANGE) bolt(player, from, to);
  else cannon(player, from, to);
}

/** Horizontal, at a right angle to a direction. */
const sideOf = (direction: Vec3): Vec3 => towards([0, 0, 0], [-direction[2], 0, direction[0]]);

/** Light leaves the weapon forwards and through two square side vents. */
function muzzle(player: EffectPlayer, at: Vec3, direction: Vec3, size: number): void {
  const side = sideOf(direction);
  const life = 0.1;
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const left = 1 - t * t;
      sprite({ shape: 'glow', position: at, size: [size * 1.3, size * 1.3], color: HOT, rim: AMBER, opacity: left * 0.9, glow: 0.6, lift: 0.5 });
      for (const [vent, length] of [[direction, 1.6], [side, 0.5], [scaled(side, -1), 0.5]] as const) {
        const reach = size * length * mix(0.6, 1, easeOut(t));
        sprite({
          shape: 'spike',
          position: at,
          size: [reach * 2, size * 0.45 * left],
          facing: { along: vent },
          color: HOT,
          rim: AMBER,
          opacity: left,
          glow: 0.2,
          lift: 0.5,
        });
      }
    },
  });
}

/** Straight sparks thrown from a hit, back towards where it came from. */
function sparks(player: EffectPlayer, at: Vec3, back: Vec3, count: number, speed: number): void {
  const side = sideOf(back);
  const pieces = Array.from({ length: Math.max(1, Math.round(count * player.detail())) }, () => {
    const spread = add(scaled(back, player.random(0.1, 1)), side, player.random(-1, 1));
    return { velocity: scaled(add(spread, [0, 1, 0], player.random(0.2, 1)), speed * player.random(0.6, 1)), life: player.random(0.14, 0.28) };
  });
  player.play({
    life: 0.28,
    draw(age, { sprite }) {
      for (const { velocity, life } of pieces) {
        if (age >= life) continue;
        const now = add(velocity, [0, -14 * age, 0]);
        const left = 1 - age / life;
        sprite({
          shape: 'streak',
          position: add(add(at, velocity, age), [0, -7 * age * age, 0]),
          size: [0.6 * left + 0.15, 0.11],
          facing: { along: towards([0, 0, 0], now) },
          color: HOT,
          rim: AMBER,
          opacity: clamp01(left * 2),
          glow: 0.3,
          lift: 0.6,
        });
      }
    },
  }, { priority: 'detail' });
}

/** A hit: four straight spikes at right angles, inside a square that snaps outwards. */
function impact(player: EffectPlayer, at: Vec3, back: Vec3, fullSize: number): void {
  // Hits crowd together at the front line, so they shrink as it fills up.
  const size = fullSize * mix(0.6, 1, player.detail());
  const life = 0.17;
  const turn = player.random(-0.25, 0.25);
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const left = 1 - t;
      sprite({ shape: 'glow', position: at, size: [size * 1.7, size * 1.7], color: HOT, rim: AMBER, opacity: left * left, glow: 0.4, lift: 1 });
      // Two crossed bars. The one along the shot is longer, so the hit has a direction.
      for (const [angle, length] of [[0, 1.9], [Math.PI / 2, 1.3]] as const) {
        const reach = (size * length * easeOut(Math.min(1, t * 2 + 0.35))) / 2;
        for (const flip of [0, Math.PI]) {
          const direction = angle + flip + turn;
          sprite({ shape: 'spike', position: at, size: [reach * 2, size * 0.3 * left], turn: direction, color: HOT, rim: AMBER, opacity: Math.min(1, left * 2), glow: 0.2, lift: 1 });
        }
      }
      const width = size * mix(0.5, 1.25, easeOut(t));
      sprite({ shape: 'frame', position: at, size: [width, width], turn: turn + Math.PI / 4, color: AMBER, opacity: left, glow: 0.2, line: 0.13 * size * left, lift: 0.9 });
    },
  });
  sparks(player, at, back, 6 * size, 5 + size);
}

/** A hot slug with the light behind it cut into dashes. */
function bolt(player: EffectPlayer, from: Vec3, to: Vec3): void {
  const direction = towards(from, to);
  const start = add(from, direction, REACH);
  const life = Math.min(LONGEST_FLIGHT, distance(start, to) / BOLT_SPEED);
  muzzle(player, start, direction, 0.75);
  player.play({
    life,
    draw(age, { sprite }) {
      const head = mixVec(start, to, age / life);
      const flown = distance(start, head);
      sprite({ shape: 'streak', position: add(head, direction, -0.4), size: [1.2, 0.28], facing: { along: direction }, color: HOT, rim: AMBER, glow: 0.2, lift: 0.4 });
      for (const [behind, length, opacity] of [[1.15, 0.45, 0.75], [1.7, 0.3, 0.45], [2.1, 0.18, 0.25]] as const) {
        if (flown < behind) continue;
        sprite({ shape: 'plate', position: add(head, direction, -behind), size: [length, 0.12], facing: { along: direction }, color: AMBER, opacity, glow: 0.4, lift: 0.4 });
      }
    },
  });
  player.after(life, () => impact(player, to, scaled(direction, -1), 0.9));
}

/** A piston punch: three parallel bars drive forwards and stop dead at the hit. */
function strike(player: EffectPlayer, from: Vec3, to: Vec3): void {
  const direction = towards(from, to);
  const side = sideOf(direction);
  const start = add(from, direction, 0.35);
  const contact = add(to, direction, -0.35);
  const life = 0.16;
  const landed = 0.05;
  player.play({
    life,
    draw(age, { sprite }) {
      const push = easeOut(span(age, 0, landed));
      const fade = 1 - span(age, landed, life);
      for (const [offset, width, lag] of [[0, 0.3, 0], [0.32, 0.14, 0.25], [-0.32, 0.14, 0.25]] as const) {
        const head = add(mixVec(start, contact, push * (1 - lag)), side, offset);
        const length = 1.1 * push * mix(0.5, 1, fade);
        sprite({ shape: 'streak', position: add(head, direction, -length / 2), size: [length, width * fade], facing: { along: direction }, color: HOT, rim: AMBER, opacity: fade, glow: 0.2, lift: 0.8 });
      }
    },
  });
  player.after(landed, () => impact(player, contact, scaled(direction, -1), 0.85));
}

/** A heavy shell on a low lob, ending in a square shock across the paving. */
function cannon(player: EffectPlayer, from: Vec3, to: Vec3): void {
  const direction = towards(from, to);
  const start = add(from, direction, REACH);
  const life = Math.min(LONGEST_FLIGHT, distance(start, to) / CANNON_SPEED);
  const lob = distance(start, to) * 0.08;
  const heightAt = (t: number) => 4 * lob * t * (1 - t);
  const placeAt = (t: number) => add(mixVec(start, to, t), [0, heightAt(t), 0]);
  muzzle(player, start, direction, 1.5);
  player.play({
    life,
    draw(age, { sprite, solid }) {
      const t = age / life;
      const head = placeAt(t);
      const heading = towards(placeAt(t - 0.02), placeAt(t + 0.02));
      solid({ visual: 'fx-robot-shell', position: head, heading: headingOf(heading[0], heading[2]), pitch: -Math.asin(heading[1]) });
      const tail = Math.min(2.6, distance(start, head));
      sprite({ shape: 'streak', position: add(head, heading, -tail / 2), size: [tail, 0.6], facing: { along: heading }, color: AMBER, rim: EMBER, opacity: 0.9, glow: 0.3 });
    },
  });
  player.after(life, () => {
    impact(player, to, scaled(direction, -1), 1.8);
    shockwave(player, to);
  });
}

/** Paving jumps, and a square runs outwards along the ground. */
function shockwave(player: EffectPlayer, at: Vec3): void {
  const life = 0.6;
  const chips = Array.from({ length: Math.round(7 * player.detail()) }, () => ({
    velocity: [player.random(-3, 3), player.random(3, 7), player.random(-3, 3)] as Vec3,
    turn: player.random(0, 6),
    scale: player.random(0.6, 1.2),
  }));
  player.play({
    life,
    draw(age, { sprite, solid }) {
      const t = span(age, 0, 0.32);
      if (t < 1) {
        const width = mix(1, 3.6, easeOut(t));
        sprite({ shape: 'frame', position: [at[0], 0.06, at[2]], size: [width, width], facing: 'ground', color: AMBER, opacity: 1 - t, glow: 0.2, line: 0.3 * (1 - t) });
      }
      const dust = age / life;
      sprite({ shape: 'glow', position: add(at, [0, dust * 0.9, -0.3]), size: [2.6 + dust, 2.2 + dust], color: SMOKE, opacity: 0.5 * (1 - dust), glow: 0 });
      for (const { velocity, turn, scale } of chips) {
        const { position } = tossed([at[0], 0.1, at[2]], velocity, age, 0.06);
        solid({ visual: 'fx-robot-rubble', position, heading: turn, pitch: turn * age * 4, scale: scale * (1 - span(age, 0.4, life)) });
      }
    },
  });
}
