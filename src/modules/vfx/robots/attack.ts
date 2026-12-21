import { headingOf } from '@contracts';
import type { Vec3 } from '@contracts';
import { add, clamp01, distance, easeOut, mix, mixVec, scaled, span, towards } from '../motion';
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
      for (const [vent, length] of [[direction, 1.3], [side, 0.75], [scaled(side, -1), 0.75]] as const) {
        const reach = size * length * mix(0.6, 1, easeOut(t));
        sprite({
          shape: 'streak',
          position: add(at, vent, reach * 0.45),
          size: [reach, size * 0.3 * left],
          facing: { along: vent },
          color: HOT,
          rim: AMBER,
          opacity: left,
          glow: 0.4,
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
          size: [0.5 * left + 0.12, 0.09],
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

/** The robots' mark on whatever they hit: a square stamp that snaps outwards. */
function impact(player: EffectPlayer, at: Vec3, back: Vec3, size: number, delay: number): void {
  const life = 0.2;
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const flash = 1 - span(age, 0, 0.09);
      if (flash > 0) {
        sprite({ shape: 'glow', position: at, size: [size * 1.5, size * 1.5], color: HOT, rim: AMBER, opacity: flash, glow: 0.5, lift: 0.8 });
      }
      const width = size * mix(0.45, 1.15, easeOut(t));
      sprite({
        shape: 'brackets',
        position: at,
        size: [width, width],
        color: AMBER,
        opacity: 1 - t ** 3,
        glow: 0.2,
        line: 0.11 * size * (1 - t * 0.7),
        portion: 0.6,
        lift: 0.8,
      });
    },
  }, { delay });
  player.play({ life: 0.001, draw: () => sparks(player, at, back, 5 * size, 5 + size) }, { delay, priority: 'detail' });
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
      sprite({ shape: 'streak', position: add(head, direction, -0.4), size: [0.95, 0.22], facing: { along: direction }, color: HOT, rim: AMBER, glow: 0.2, lift: 0.4 });
      for (const [behind, length, opacity] of [[1.15, 0.45, 0.75], [1.7, 0.3, 0.45], [2.1, 0.18, 0.25]] as const) {
        if (flown < behind) continue;
        sprite({ shape: 'plate', position: add(head, direction, -behind), size: [length, 0.09], facing: { along: direction }, color: AMBER, opacity, glow: 0.4, lift: 0.4 });
      }
    },
  });
  impact(player, to, scaled(direction, -1), 0.95, life);
}

/** A straight cut across the target. */
function strike(player: EffectPlayer, from: Vec3, to: Vec3): void {
  const direction = towards(from, to);
  const side = sideOf(direction);
  const flip = player.random() < 0.5 ? -1 : 1;
  const cut = towards([0, 0, 0], add(scaled(side, flip), [0, -0.55, 0]));
  const at = add(to, direction, -0.35);
  const life = 0.15;
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const swing = easeOut(span(t, 0, 0.55));
      const fade = 1 - span(t, 0.5, 1);
      const length = mix(0.6, 1.9, swing);
      sprite({
        shape: 'streak',
        position: add(at, cut, mix(-0.8, 0.15, swing)),
        size: [length, 0.34 * fade],
        facing: { along: cut },
        color: HOT,
        rim: AMBER,
        opacity: fade,
        glow: 0.3,
        lift: 0.8,
      });
    },
  });
  impact(player, to, scaled(direction, -1), 0.8, 0.05);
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
      sprite({ shape: 'streak', position: add(head, heading, -tail / 2), size: [tail, 0.42], facing: { along: heading }, color: HOT, rim: EMBER, opacity: 0.85, glow: 0.3 });
    },
  });
  impact(player, to, scaled(direction, -1), 2, life);
  const shock = 0.38;
  player.play({
    life: shock,
    draw(age, { sprite }) {
      const t = age / shock;
      const width = mix(1, 4.2, easeOut(t));
      sprite({ shape: 'frame', position: [to[0], 0.06, to[2]], size: [width, width], facing: 'ground', color: AMBER, opacity: (1 - t) * 0.8, glow: 0.3, line: 0.22 * (1 - t) });
      sprite({ shape: 'glow', position: add(to, [0, 0.4 + t, 0]), size: [2.4 + t, 2 + t], color: SMOKE, opacity: 0.45 * (1 - t), glow: 0 });
    },
  }, { delay: life });
}
