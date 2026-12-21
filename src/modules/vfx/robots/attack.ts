import { headingOf } from '@contracts';
import type { Vec3 } from '@contracts';
import { add, clamp01, distance, easeOut, mix, mixVec, scaled, span, tossed, towards } from '../motion';
import type { EffectPlayer } from '../player';
import { LONGEST_FLIGHT } from '../side';
import type { Attack, TowerShot } from '../side';
import { VIOLET, VIOLET_HOT } from './palette';

/** Metres per second. The rules apply damage at once, so shots must be quick. */
const BOLT_SPEED = 38;
const CANNON_SPEED = 32;
/** From the middle of the attacker to the end of its weapon. */
const REACH = 0.8;
const CANNON_REACH = 2.2;

/** Hundreds of blows and bolts land every second, so they stay tiny. The cannon is rare and big. */
export function robotAttack(player: EffectPlayer, { attacker, from, to, jumps }: Attack): void {
  if (attacker.role === 'giant') cannon(player, from, to);
  else if (attacker.role === 'shooter') bolt(player, from, to, jumps ?? []);
  else strike(player, from, to);
}

/** Buildings and the core fire the same slug as a shooter. An outline on the ground shows how far a shot with splash reaches. */
export function robotDefence(player: EffectPlayer, { from, to, splash }: TowerShot): void {
  bolt(player, from, to, []);
  if (splash > 0) player.after(flightOf(from, to), () => splashMark(player, [to[0], 0.06, to[2]], splash));
}

function splashMark(player: EffectPlayer, at: Vec3, radius: number): void {
  const life = 0.25;
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const width = 2 * radius * mix(0.4, 1, easeOut(t));
      sprite({ shape: 'frame', position: at, size: [width, width], facing: 'ground', color: VIOLET, opacity: 0.8 * (1 - t), glow: 0.2, line: 0.14 });
    },
  });
}

/** Horizontal, at a right angle to a direction. */
const sideOf = (direction: Vec3): Vec3 => towards([0, 0, 0], [-direction[2], 0, direction[0]]);
const reversed = (direction: Vec3): Vec3 => scaled(direction, -1);

/** Straight sparks thrown from a hit, back towards where it came from. */
function sparks(player: EffectPlayer, at: Vec3, back: Vec3, count: number, speed: number, length: number): void {
  const side = sideOf(back);
  const pieces = Array.from({ length: Math.max(1, Math.round(count * player.detail())) }, () => {
    const spread = add(scaled(back, player.random(0.1, 1)), side, player.random(-1, 1));
    return { velocity: scaled(add(spread, [0, 1, 0], player.random(0.2, 1)), speed * player.random(0.6, 1)), life: player.random(0.1, 0.24) };
  });
  player.play({
    life: 0.24,
    draw(age, { sprite }) {
      for (const { velocity, life } of pieces) {
        if (age >= life) continue;
        const left = 1 - age / life;
        sprite({
          shape: 'streak',
          position: add(add(at, velocity, age), [0, -7 * age * age, 0]),
          size: [length * (left + 0.25), length * 0.2],
          facing: { along: towards([0, 0, 0], add(velocity, [0, -14 * age, 0])) },
          color: VIOLET_HOT,
          rim: VIOLET,
          opacity: clamp01(left * 2),
          glow: 0.3,
          lift: 0.6,
        });
      }
    },
  }, { priority: 'detail' });
}

/** An ordinary hit: one blink and a spark or two. */
function tick(player: EffectPlayer, at: Vec3, back: Vec3): void {
  const life = 0.1;
  player.play({
    life,
    draw: (age, { sprite }) =>
      sprite({ shape: 'glow', position: at, size: [0.8, 0.8], color: VIOLET_HOT, rim: VIOLET, opacity: 1 - age / life, glow: 0.4, lift: 0.8 }),
  }, { priority: 'detail' });
  sparks(player, at, back, 2, 4, 0.35);
}

/** A blow: a short bar drives forwards and stops dead at the hit. */
function strike(player: EffectPlayer, from: Vec3, to: Vec3): void {
  const direction = towards(from, to);
  const start = add(from, direction, 0.35);
  const contact = add(to, direction, -0.35);
  const life = 0.12;
  const landed = 0.05;
  player.play({
    life,
    draw(age, { sprite }) {
      const push = easeOut(span(age, 0, landed));
      const fade = 1 - span(age, landed, life);
      const length = 0.9 * push;
      sprite({ shape: 'streak', position: add(mixVec(start, contact, push), direction, -length / 2), size: [length, 0.22 * fade], facing: { along: direction }, color: VIOLET_HOT, rim: VIOLET, opacity: fade, glow: 0.2, lift: 0.8 });
    },
  });
  player.after(landed, () => tick(player, contact, reversed(direction)));
}

/** Seconds that a slug is on its way. */
const flightOf = (from: Vec3, to: Vec3): number => Math.min(LONGEST_FLIGHT, Math.max(0, distance(from, to) - REACH) / BOLT_SPEED);

/** A thin slug with the light behind it cut into dashes. Then its charge jumps on through the enemies nearby. */
function bolt(player: EffectPlayer, from: Vec3, to: Vec3, jumps: readonly Vec3[]): void {
  const direction = towards(from, to);
  const start = add(from, direction, REACH);
  const life = flightOf(from, to);
  player.play({
    life,
    draw(age, { sprite }) {
      const head = mixVec(start, to, age / life);
      const flown = distance(start, head);
      sprite({ shape: 'streak', position: add(head, direction, -0.4), size: [1, 0.2], facing: { along: direction }, color: VIOLET_HOT, rim: VIOLET, glow: 0.2, lift: 0.4 });
      for (const [behind, length, opacity] of [[1.15, 0.45, 0.8], [1.7, 0.3, 0.5]] as const) {
        if (flown < behind) continue;
        sprite({ shape: 'plate', position: add(head, direction, -behind), size: [length, 0.09], facing: { along: direction }, color: VIOLET, opacity, glow: 0.3, lift: 0.4 });
      }
    },
  });
  player.after(life, () => {
    tick(player, to, reversed(direction));
    if (jumps.length) arc(player, [to, ...jumps]);
  });
}

/** Seconds for the charge to cross from one enemy to the next. */
const JUMP = 0.05;
const ARC_FADE = 0.22;

/** The charge runs from enemy to enemy in straight lines and square corners, like a track on a circuit board. */
function arc(player: EffectPlayer, stops: readonly Vec3[]): void {
  const lines = stops.slice(1).flatMap((stop, i) => {
    const last = stops[i]!;
    // Half way along, then across, then the rest. Alternate jumps start across, so a chain never doubles back over itself.
    const corners: Vec3[] = i % 2
      ? [last, [last[0], last[1], (last[2] + stop[2]) / 2], [stop[0], stop[1], (last[2] + stop[2]) / 2], stop]
      : [last, [(last[0] + stop[0]) / 2, last[1], last[2]], [(last[0] + stop[0]) / 2, stop[1], stop[2]], stop];
    return corners.slice(1).map((end, k) => ({ start: corners[k]!, end, at: (i + k / 3) * JUMP }));
  });
  player.play({
    life: (stops.length - 1) * JUMP + ARC_FADE,
    draw(age, { sprite }) {
      for (const { start, end, at } of lines) {
        const reach = span(age, at, at + JUMP / 3);
        const length = distance(start, end) * reach;
        if (length < 0.02) continue;
        const fade = 1 - span(age, at + 0.06, at + ARC_FADE);
        const direction = towards(start, end);
        // A little longer than the gap, so that the corners close.
        sprite({ shape: 'plate', position: add(start, direction, length / 2), size: [length + 0.12, 0.05 + 0.08 * fade], facing: { along: direction }, color: mixVec(VIOLET, VIOLET_HOT, fade * fade), opacity: fade, glow: 0.3, line: 0.2, lift: 1 });
      }
    },
  });
  stops.slice(1).forEach((stop, i) => player.after((i + 1) * JUMP, () => tick(player, stop, [0, 1, 0])));
}

/** The giant's shot: a heavy shell on a low lob, and the one ordinary attack that shakes the ground. */
function cannon(player: EffectPlayer, from: Vec3, to: Vec3): void {
  const direction = towards(from, to);
  const start = add(from, direction, CANNON_REACH);
  const ground: Vec3 = [to[0], 0, to[2]];
  const life = Math.min(LONGEST_FLIGHT, distance(start, to) / CANNON_SPEED);
  const lob = distance(start, to) * 0.1;
  const placeAt = (t: number) => add(mixVec(start, to, t), [0, 4 * lob * t * (1 - t), 0]);
  recoil(player, start, direction);
  player.play({
    life,
    draw(age, { sprite, solid }) {
      const t = age / life;
      const head = placeAt(t);
      const heading = towards(placeAt(t - 0.02), placeAt(t + 0.02));
      solid({ visual: 'fx-robot-shell', position: head, heading: headingOf(heading[0], heading[2]), pitch: -Math.asin(heading[1]), scale: 1.1 });
      const tail = Math.min(3.6, distance(start, head));
      sprite({ shape: 'streak', position: add(head, heading, -tail / 2), size: [tail, 0.7], facing: { along: heading }, color: VIOLET_HOT, rim: VIOLET, opacity: 0.9, glow: 0.3 });
    },
  });
  player.after(life, () => {
    burst(player, to);
    sparks(player, to, reversed(direction), 9, 8, 0.7);
    rubble(player, ground);
  });
}

/** Light leaves the muzzle forwards, and through two square side vents. */
function recoil(player: EffectPlayer, at: Vec3, direction: Vec3): void {
  const side = sideOf(direction);
  const life = 0.13;
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const left = 1 - t * t;
      sprite({ shape: 'glow', position: at, size: [2, 2], color: VIOLET_HOT, rim: VIOLET, opacity: left * 0.9, glow: 0.5, lift: 0.5 });
      for (const [vent, length] of [[direction, 2.6], [side, 1.1], [reversed(side), 1.1]] as const) {
        sprite({ shape: 'spike', position: at, size: [2 * length * mix(0.6, 1, easeOut(t)), 0.7 * left], facing: { along: vent }, color: VIOLET_HOT, rim: VIOLET, opacity: left, glow: 0.2, lift: 0.5 });
      }
    },
  });
}

/** One star of four spikes, about as wide as the unit it hits, so that hits side by side stay apart. */
function burst(player: EffectPlayer, at: Vec3): void {
  const life = 0.22;
  const size = 1.25;
  const turn = player.random(-0.2, 0.2);
  player.play({
    life,
    draw(age, { sprite }) {
      const t = age / life;
      const left = 1 - t;
      sprite({ shape: 'glow', position: at, size: [size * 1.7, size * 1.7], color: VIOLET_HOT, rim: VIOLET, opacity: 0.8 * left * left, glow: 0.4, lift: 1.5 });
      // The bar along the lane is longer, so the hit has a direction.
      for (const [angle, length] of [[0, 1.9], [Math.PI, 1.9], [Math.PI / 2, 1.3], [-Math.PI / 2, 1.3]] as const) {
        const reach = size * length * easeOut(Math.min(1, t * 2 + 0.35));
        sprite({ shape: 'spike', position: at, size: [reach, size * 0.32 * left], turn: angle + turn, color: VIOLET_HOT, rim: VIOLET, opacity: Math.min(1, left * 2), glow: 0.2, lift: 1.5 });
      }
    },
  });
}

/** A few chips of paving jump. No ring on the ground: the shot hits one enemy, and a ring would promise more. */
function rubble(player: EffectPlayer, at: Vec3): void {
  const life = 0.55;
  const chips = Array.from({ length: Math.round(7 * player.detail()) }, () => ({
    velocity: [player.random(-3, 3), player.random(3, 7), player.random(-3, 3)] as Vec3,
    turn: player.random(0, 6),
    scale: player.random(0.6, 1.2),
  }));
  player.play({
    life,
    draw(age, { solid }) {
      for (const { velocity, turn, scale } of chips) {
        const { position } = tossed(add(at, [0, 0.1, 0]), velocity, age, 0.06);
        solid({ visual: 'fx-robot-rubble', position, heading: turn, pitch: turn * age * 4, scale: scale * (1 - span(age, 0.35, life)) });
      }
    },
  });
}
