import { BLAST, waveReach } from '@contracts';
import type { DrawItem, Vec3 } from '@contracts';
import type { Effect, Paint } from '../player';
import { clamp01, easeIn, easeOut, mix, snapIn, span } from '../motion';
import { LONGEST_FLIGHT } from '../side';
import { BLUSH, LIME, PINK, SHADE, SPRING, TAU, easeInOut, lifeSize, pick, pickBetween } from './growth';

/**
 * What each effect has to say:
 *
 *   nick                  a small hit, almost unseen
 *   sweep, burst, blast   pink and sharp: something big was hurt
 *   lob                   a pod in the air, and its shadow on the way to where it lands
 *   dart                  a grove's thorn: thin and quick, because it hurts only one
 *   heal                  upright yellow-green seedlings: something got better
 *   bud                   a green bud opens: something arrived
 *   fall                  wilted leaves and one pale flower: something is gone
 *   wilt                  the same for a building, which sags and browns first
 *   shieldHit             pink petals close over a core's shield
 *
 * Pink glow is kept for harm. Pieces stay low or at the edge of a unit, so the
 * unit itself is always visible. `size` is 1 for a runner and about 2 for a tank,
 * `seed` varies one from the next, and `detail` is the crowd's detail number.
 */

/** A piece thrown outwards that arcs, tumbles and shrinks away. */
function fling(
  paint: Paint, visual: string, from: Vec3, age: number, life: number, scale: number,
  velocity: Vec3, gravity: number, seed: number,
): void {
  if (age <= 0 || age >= life) return;
  const t = age / life;
  // Air drag: most of the distance is covered early.
  const travel = (1 - Math.exp(-3.2 * t)) * (life / 3.2);
  const y = from[1] + velocity[1] * travel - (gravity * age * age) / 2;
  paint.solid({
    visual,
    position: [from[0] + velocity[0] * travel, Math.max(0.06, y), from[2] + velocity[2] * travel],
    heading: pick(seed, 1) * TAU + age * pickBetween(seed, 2, -7, 7),
    pitch: pick(seed, 3) * TAU + age * pickBetween(seed, 4, 4, 10),
    roll: pick(seed, 5) * TAU,
    scale: scale * Math.min(1, t * 9) * (1 - easeIn(t)),
  });
}

/** Fewer pieces when much is happening at once. */
const some = (count: number, detail: number): number => Math.max(2, Math.round(count * detail));

/** An ordinary bite or claw: one thin sliver, gone at once, so that hundreds of them never hide a big moment. */
export function nick(at: Vec3, size: number, seed: number): Effect {
  const turn = pickBetween(seed, 0, 0.5, 1.1) * (pick(seed, 1) < 0.5 ? -1 : 1);
  const life = 0.11;
  return {
    life,
    draw(age, { sprite }) {
      const t = age / life;
      sprite({ shape: 'leaf', position: at, size: [size * mix(0.4, 0.6, easeOut(t)), size * 0.13 * (1 - t)], turn, color: BLUSH, rim: PINK, opacity: 1 - t, glow: 0.2, lift: 0.8 });
    },
  };
}

/**
 * A giant's sweep: a thorned whip swings in from the side, stops on its target and throws petals off it.
 * It hurts only that one, so it must not seem to mow down everybody in front.
 * The whip is flat, so units stay visible above and below it.
 */
export function sweep(at: Vec3, heading: number, reach: number, seed: number, detail: number): Effect {
  const side = pick(seed, 0) < 0.5 ? -1 : 1;
  const turnAt = (age: number): number => heading + side * mix(-1.7, 0.3, easeInOut(span(age, 0, 0.26)));
  return {
    life: 0.8,
    draw(age, paint) {
      const thin = 1 - easeIn(span(age, 0.24, 0.45));
      if (thin > 0) {
        paint.solid({
          visual: 'fx-nature-slash',
          position: at,
          heading: turnAt(age),
          // Turned over, the same whip swings the other way.
          roll: (side < 0 ? Math.PI : 0) + 0.12,
          scale: reach * mix(0.75, 1, easeOut(span(age, 0, 0.15))) * thin,
        });
      }
      const petals = some(12, detail);
      for (let i = 0; i < petals; i++) {
        const born = 0.12 + (i / petals) * 0.1;
        const angle = heading + side * pickBetween(seed, i + 60, -0.45, 0.2);
        const out: Vec3 = [Math.sin(angle), 0, Math.cos(angle)];
        const far = reach * pickBetween(seed, i + 1, 0.7, 0.95);
        const velocity: Vec3 = [out[0] * 5 + out[2] * side * 5, pickBetween(seed, i + 30, 3, 6), out[2] * 5 - out[0] * side * 5];
        fling(paint, 'fx-nature-petal', [at[0] + out[0] * far, at[1] * 0.7, at[2] + out[2] * far], age - born, 0.55, 1.7, velocity, 12, seed + i * 17);
      }
    },
  };
}

/** A core's shield breaks: petals are drawn in, then a standing wave of them rolls out. `broken` is the middle of the lost shield. */
export function blast(at: Vec3, broken: Vec3, radius: number, seed: number, detail: number): Effect {
  const spin = pick(seed, 0) * TAU;
  return {
    life: BLAST.gather + BLAST.wave,
    draw(age, paint) {
      const drawnIn = span(age, 0, BLAST.gather);
      if (drawnIn < 1) {
        const glow = mix(1, 6, easeIn(drawnIn));
        paint.sprite({ shape: 'glow', position: at, size: [glow, glow], color: BLUSH, rim: PINK, opacity: 0.9 * drawnIn, glow: 0.5, lift: 3 });
        for (let i = 0; i < 14; i++) {
          const angle = spin + (i / 14) * TAU + drawnIn * 1.6;
          const away = mix(6, 0.4, easeIn(drawnIn));
          paint.solid({
            visual: 'fx-nature-petal',
            position: [at[0] + Math.sin(angle) * away, at[1] + pickBetween(seed, i + 20, -0.9, 1.4) * (1 - drawnIn), at[2] + Math.cos(angle) * away],
            heading: angle + Math.PI,
            pitch: 1,
            scale: 2 * Math.min(1, drawnIn * 5),
          });
        }
        return;
      }
      const since = age - BLAST.gather;
      const front = waveReach(since, radius);
      const left = 1 - easeIn(since / BLAST.wave);
      const flash = 1 - span(since, 0, 0.22);
      if (flash > 0) paint.sprite({ shape: 'glow', position: at, size: [12, 12], color: BLUSH, rim: PINK, opacity: 0.8 * flash, glow: 0.5, lift: 4 });
      // A bright crest, and a wash behind it that fades in steps.
      for (const [line, opacity] of [[Math.min(front * 0.3, 3), 0.12], [Math.min(front * 0.15, 1.5), 0.16], [0.3, 0.9]] as const) {
        paint.sprite({
          shape: 'ring', position: [at[0], 0.08, at[2]], size: [front * 2, front * 2], facing: 'ground',
          color: opacity < 0.5 ? PINK : BLUSH, rim: PINK, opacity: opacity * left, glow: 0.3, line, lift: 0.5,
        });
      }
      const petals = Math.round(80 * Math.max(0.6, detail));
      for (let i = 0; i < petals; i++) {
        const angle = spin + ((i + pickBetween(seed, i + 40, -0.25, 0.25)) / petals) * TAU;
        const away = front * (i % 2 ? 0.98 : 0.88) - pick(seed, i + 140) * 0.5;
        const bob = Math.sin(age * 9 + i * 1.9);
        paint.solid({
          visual: 'fx-nature-petal',
          position: [at[0] + Math.sin(angle) * away, (0.5 + Math.abs(bob) * 0.7) * left, at[2] + Math.cos(angle) * away],
          heading: angle,
          // Standing up and leaning the way the wave rolls.
          pitch: 0.5 + bob * 0.35,
          roll: pickBetween(seed, i + 240, -0.4, 0.4),
          // They swell as they spread, so the wave stays whole.
          scale: pickBetween(seed, i + 340, 0.8, 1.2) * mix(2, 4.5, span(front, 2, 16)) * (i % 2 ? 1 : 0.7) * left,
        });
      }
      // What is left of the shield flies off on its own side.
      const side = Math.atan2(broken[2] - at[2], broken[0] - at[0]);
      for (let i = 0; i < 6; i++) {
        const angle = side + pickBetween(seed, i + 440, -0.9, 0.9);
        const speed = pickBetween(seed, i + 450, 6, 13);
        fling(paint, 'fx-nature-sepal', broken, since, BLAST.wave, 1,
          [Math.cos(angle) * speed, pickBetween(seed, i + 460, 4, 9), Math.sin(angle) * speed], 14, seed + i * 19);
      }
    },
  };
}

/** The core is struck: three petals fan out for a moment over the shield in the way, whose middle is `at`. */
export function shieldHit(at: Vec3): Effect {
  const life = 0.3;
  return {
    life,
    draw(age, { sprite }) {
      const t = age / life;
      for (const turn of [-0.6, 0, 0.6]) {
        sprite({
          shape: 'leaf', position: [at[0] - Math.sin(turn) * 0.5, at[1], at[2]], size: [mix(1.5, 2, easeOut(t)), 0.7],
          turn: Math.PI / 2 + turn, color: PINK, rim: BLUSH, opacity: 0.8 * (1 - t), glow: 0.4, lift: 1.2,
        });
      }
    },
  };
}

/** A thorn shot straight at one enemy, quick enough to land before its hurt shows. */
export function dart(from: Vec3, to: Vec3): Effect {
  const across = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const life = Math.min(LONGEST_FLIGHT, Math.max(0.08, across / 36));
  const heading = Math.atan2(to[0] - from[0], to[2] - from[2]);
  const down = Math.atan2(from[1] - to[1], across);
  return {
    life,
    draw(age, { solid }) {
      const t = age / life;
      solid({
        visual: 'fx-nature-thorn',
        position: [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)],
        heading,
        // The thorn grows upwards, so a quarter turn lays it along its flight.
        pitch: Math.PI / 2 + down,
        // It grows out of the grove and sinks into its target.
        scale: 0.8 * clamp01(t * 6) * clamp01((1 - t) * 6),
      });
    },
  };
}

/** Seconds a lobbed pod is in the air. */
export const flightTime = (distance: number): number => Math.min(LONGEST_FLIGHT, Math.max(0.24, distance / 24));

/** A seed pod thrown in an arc. If `marked`, a ring closes on the landing spot. */
export function lob(from: Vec3, to: Vec3, size: number, radius: number, seed: number, detail: number, marked: boolean): Effect {
  const across = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const flight = flightTime(across);
  const rise = 0.7 + across * 0.16;
  const heading = Math.atan2(to[0] - from[0], to[2] - from[2]);
  const along = (t: number): Vec3 => [mix(from[0], to[0], t), mix(from[1], 0.2, t) + 4 * rise * t * (1 - t), mix(from[2], to[2], t)];
  return {
    life: flight + 0.34,
    draw(age, paint) {
      const t = age / flight;
      if (t < 1) {
        const climb = (0.2 - from[1] + 4 * rise * (1 - 2 * t)) / Math.max(across, 0.1);
        const [x, height, z] = along(t);
        // Its shadow tells how high it is and where it is going.
        const spread = size * mix(1, 1.6, clamp01(height / 3));
        paint.sprite({ shape: 'glow', position: [x, 0.04, z], size: [spread, spread], facing: 'ground', color: SHADE, opacity: 0.75, glow: 0 });
        paint.sprite({ shape: 'glow', position: [x, height, z], size: [size * 1.1, size * 1.1], color: PINK, opacity: 0.45, glow: 0.4 });
        paint.solid({
          visual: 'fx-nature-pod',
          position: [x, height, z],
          heading,
          pitch: -Math.atan(climb),
          roll: age * 9 + seed,
          scale: size * mix(0.6, 1, clamp01(t * 5)),
        });
        if (marked) {
          paint.solid({
            visual: 'fx-nature-ring',
            position: [to[0], 0.03, to[2]],
            heading: age * 2.2,
            scale: radius * mix(1.12, 0.8, easeInOut(t)) * Math.max(0, snapIn(clamp01(t * 3))),
          });
        }
      }
      const trail = some(7, detail);
      for (let i = 0; i < trail; i++) {
        const born = ((i + 0.5) / trail) * flight;
        const sideways = pickBetween(seed, i * 2, -0.7, 0.7);
        const drift: Vec3 = [Math.cos(heading) * sideways, pickBetween(seed, i * 2 + 1, -0.3, 0.6), -Math.sin(heading) * sideways];
        fling(paint, 'fx-nature-leaf', along(born / flight), age - born, 0.34, 0.65 * size, drift, 2, seed + i * 31);
      }
    },
  };
}

/** A pod bursting: hooked thorns stab up around the landing spot, leaning outwards. */
export function burst(at: Vec3, size: number, radius: number, seed: number, detail: number): Effect {
  const spin = pick(seed, 0) * TAU;
  return {
    life: 0.6,
    draw(age, paint) {
      const open = age < 0.05 ? mix(0.5, 1, age / 0.05) : 1 - easeInOut(span(age, 0.06, 0.22));
      const wide = radius * mix(1.4, 2.5, easeOut(span(age, 0, 0.25)));
      // Broken ground first, then the light on it.
      paint.sprite({ shape: 'glow', position: [at[0], 0.03, at[2]], size: [radius * 2.6, radius * 2.6], facing: 'ground', color: SHADE, opacity: 0.7 * (1 - easeIn(span(age, 0.1, 0.55))), glow: 0 });
      paint.sprite({ shape: 'glow', position: [at[0], 0.05, at[2]], size: [wide, wide], facing: 'ground', color: BLUSH, rim: PINK, opacity: 0.8 * (1 - span(age, 0, 0.25)), glow: 0.5, lift: 1.2 });
      paint.solid({ visual: 'fx-nature-flash', position: [at[0], 0.8, at[2]], heading: spin, pitch: 0.35, scale: radius * 0.85 * open });
      const thorns = Math.max(5, Math.round(8 * detail));
      for (let i = 0; i < thorns; i++) {
        const angle = spin + ((i + pickBetween(seed, i + 1, -0.22, 0.22)) / thorns) * TAU;
        const away = radius * pickBetween(seed, i + 20, 0.62, 0.8);
        const start = pickBetween(seed, i + 40, 0, 0.05);
        const up = lifeSize(age, start, start + 0.12, 0.26, 0.5);
        if (up <= 0) continue;
        paint.solid({
          visual: 'fx-nature-thorn',
          position: [at[0] + Math.sin(angle) * away, -0.05, at[2] + Math.cos(angle) * away],
          heading: angle,
          pitch: 0.35,
          scale: up * size * pickBetween(seed, i + 60, 0.75, 1.05),
        });
      }
      petalsFrom(paint, at, age, some(7, detail), size, radius, seed);
    },
  };
}

function petalsFrom(paint: Paint, at: Vec3, age: number, count: number, size: number, radius: number, seed: number): void {
  const spin = pick(seed, 0) * TAU + 0.3;
  for (let i = 0; i < count; i++) {
    const angle = spin + (i / count) * TAU;
    const speed = pickBetween(seed, i + 80, 4, 6) * radius;
    const velocity: Vec3 = [Math.sin(angle) * speed, pickBetween(seed, i + 100, 4, 7), Math.cos(angle) * speed];
    fling(paint, 'fx-nature-petal', [at[0], 0.3, at[2]], age, 0.6, 0.75 * size, velocity, 12, seed + i * 13);
  }
}

/** A pod that lands where one has just burst only adds a few petals. */
export function scatter(at: Vec3, size: number, radius: number, seed: number): Effect {
  return { life: 0.6, draw: (age, paint) => petalsFrom(paint, at, age, 3, size, radius, seed) };
}

/**
 * The body lights up from within, leaves rise off it and seedlings spring up around the feet.
 * Nature's units are green too, so what says "healing" is the pale light and leaves that leave the body upwards.
 * `spot` gives the place each frame, because the unit may be walking.
 */
export function heal(spot: (paint: Paint) => Vec3, size: number, seed: number, detail: number): Effect {
  const spin = pick(seed, 0) * TAU;
  return {
    life: 1.1,
    draw(age, paint) {
      const at = spot(paint);
      paint.sprite({
        shape: 'glow',
        position: [at[0], 0.04, at[2]],
        size: [size * 3, size * 3],
        facing: 'ground',
        color: LIME,
        opacity: 0.6 * span(age, 0, 0.15) * (1 - easeInOut(span(age, 0.45, 1.05))),
        glow: 0,
      });
      const light = Math.sin(Math.PI * span(age, 0, 0.8));
      paint.sprite({ shape: 'glow', position: [at[0], size * 1.1, at[2]], size: [size * 3, size * 3], color: SPRING, rim: LIME, opacity: 0.5 * light, glow: 0.3, lift: 1.5 });
      const sprouts = Math.max(4, Math.round(6 * detail));
      for (let i = 0; i < sprouts; i++) {
        const angle = spin + (i / sprouts) * TAU;
        const start = (i / sprouts) * 0.3;
        const grown = lifeSize(age, start, start + 0.2, 0.7 + start * 0.5, 0.95 + start * 0.5);
        if (grown <= 0) continue;
        const away = size * pickBetween(seed, i + 1, 0.72, 0.88);
        paint.solid({
          visual: 'fx-nature-sprout',
          position: [at[0] + Math.sin(angle) * away, 0, at[2] + Math.cos(angle) * away],
          heading: pickBetween(seed, i + 20, -0.5, 0.5),
          roll: Math.sin(age * 9 + i) * 0.1,
          scale: grown * size * pickBetween(seed, i + 40, 0.8, 1),
        });
      }
      const rising = some(5, detail);
      for (let i = 0; i < rising; i++) {
        const t = span(age, 0.05 + i * 0.07, 0.75 + i * 0.07);
        if (t <= 0 || t >= 1) continue;
        const angle = spin + (i / rising) * TAU + t * 1.2;
        const away = size * 0.55;
        const place: Vec3 = [at[0] + Math.sin(angle) * away, size * mix(1.2, 2.9, easeOut(t)), at[2] + Math.cos(angle) * away];
        const shown = Math.sin(Math.PI * t) ** 0.6;
        // Two leaves in a V, always turned to the camera.
        for (const lean of [-0.55, 0.55]) {
          paint.sprite({
            shape: 'leaf', position: [place[0] + Math.sin(lean) * size * 0.2, place[1], place[2]], size: [size * 0.6, size * 0.24],
            turn: Math.PI / 2 - lean, color: SPRING, rim: LIME, opacity: shown, glow: 0.3, lift: 1.5,
          });
        }
      }
    },
  };
}

/** A bud pushes out of the ground and opens on the new unit, among curled ferns. */
export function bud(at: Vec3, size: number, seed: number, detail: number): Effect {
  const spin = pick(seed, 0) * TAU;
  const walls = 5;
  return {
    life: 0.95,
    draw(age, paint) {
      const rise = lifeSize(age, 0, 0.14, 0.42, 0.8);
      const open = snapIn(span(age, 0.16, 0.42));
      const soil = size * 2.6 * span(age, 0, 0.1);
      paint.sprite({ shape: 'glow', position: [at[0], 0.03, at[2]], size: [soil, soil], facing: 'ground', color: SHADE, opacity: 0.75 * (1 - span(age, 0.55, 0.95)), glow: 0 });
      for (let i = 0; i < walls; i++) {
        const angle = spin + (i / walls) * TAU;
        const hinge = size * 0.2 * rise;
        paint.solid({
          visual: 'fx-nature-sepal',
          position: [at[0] + Math.sin(angle) * hinge, -0.04, at[2] + Math.cos(angle) * hinge],
          // The inside faces the middle, so a negative pitch folds it outwards.
          heading: angle + Math.PI,
          pitch: mix(0.12, -1.2, open),
          scale: rise * size * 1.08,
        });
      }
      const ferns = Math.max(3, Math.round(4 * detail));
      for (let i = 0; i < ferns; i++) {
        const angle = spin + ((i + 0.5) / ferns) * TAU;
        const start = 0.12 + i * 0.05;
        const grown = lifeSize(age, start, start + 0.25, 0.62, 0.95);
        if (grown <= 0) continue;
        const away = size * 0.95;
        paint.solid({
          visual: 'fx-nature-fiddlehead',
          position: [at[0] + Math.sin(angle) * away, -0.03, at[2] + Math.cos(angle) * away],
          heading: angle + Math.PI,
          pitch: mix(0.35, -0.25, easeInOut(span(age, start, 0.7))),
          scale: grown * size * 0.85,
        });
      }
    },
  };
}

/** Wilted leaves come off the falling body, which the animation module draws, and one flower grows where it stood. */
export function fall(at: Vec3, size: number, seed: number, detail: number): Effect {
  return {
    life: 1.3,
    draw(age, paint) {
      const leaves = some(5, detail);
      for (let i = 0; i < leaves; i++) {
        const life = pickBetween(seed, i, 0.7, 1.05);
        if (age >= life) continue;
        const t = age / life;
        const angle = (i / leaves) * TAU + pick(seed, i + 20);
        const burstOut = easeOut(clamp01(age / 0.35));
        const away = size * (0.25 + pickBetween(seed, i + 40, 0.35, 0.75) * burstOut);
        const top = size * pickBetween(seed, i + 60, 0.9, 1.5);
        const sway = Math.sin(age * 7 + i * 1.7) * 0.14 * size * t;
        const y = mix(size * 0.6, top, easeOut(clamp01(age / 0.25))) * (1 - easeInOut(span(age, 0.2, life)));
        paint.solid({
          visual: 'fx-nature-husk',
          position: [at[0] + Math.sin(angle) * away + sway, y + 0.06, at[2] + Math.cos(angle) * away],
          heading: angle + age * pickBetween(seed, i + 80, -3, 3),
          pitch: 1.2 + Math.sin(age * 7 + i * 1.7) * 0.6,
          roll: Math.cos(age * 6 + i) * 0.5,
          scale: size * 1.05 * Math.min(1, 0.5 + age * 10) * (1 - easeIn(t)),
        });
      }
      const grown = lifeSize(age, 0.35, 0.65, 1, 1.3);
      if (grown > 0) {
        paint.solid({
          visual: 'fx-nature-bloom',
          position: [at[0], 0, at[2]],
          heading: pick(seed, 7) * TAU,
          roll: Math.sin(age * 5) * 0.08,
          scale: grown * size * 1.1,
        });
      }
    },
  };
}

/** A grove browns, sags to one side and sinks, and its leaves come off in a ring. `parts` are its models, and `stance` is how it stood. */
export function wilt(parts: readonly string[], stance: Pick<DrawItem, 'heading' | 'scale'>, at: Vec3, seed: number, detail: number): Effect {
  const lean = pick(seed, 0) < 0.5 ? -1 : 1;
  const spin = pick(seed, 1) * TAU;
  const life = 1.2;
  return {
    life,
    draw(age, paint) {
      const brown = easeOut(span(age, 0, 0.25));
      const sunk = easeIn(span(age, 0.1, 0.65));
      paint.sprite({ shape: 'glow', position: [at[0], 0.04, at[2]], size: [6.5, 6.5], facing: 'ground', color: SHADE, opacity: 0.7 * span(age, 0, 0.2) * (1 - easeInOut(span(age, 0.6, life))), glow: 0 });
      if (sunk < 1) {
        const sagging: Omit<DrawItem, 'visual'> = {
          ...stance,
          position: [at[0], -0.8 * sunk, at[2]],
          roll: lean * 0.5 * sunk,
          scale: (stance.scale ?? 1) * mix(1, 0.35, sunk) * (1 - span(sunk, 0.8, 1)),
          tint: [mix(1, 0.6, brown), mix(1, 0.35, brown), mix(1, 0.4, brown)],
        };
        for (const visual of parts) paint.solid({ visual, ...sagging });
      }
      const leaves = some(18, detail);
      for (let i = 0; i < leaves; i++) {
        const angle = spin + ((i + pickBetween(seed, i + 10, -0.3, 0.3)) / leaves) * TAU;
        const speed = pickBetween(seed, i + 40, 4, 8);
        const from: Vec3 = [at[0] + Math.sin(angle) * 1.5, pickBetween(seed, i + 70, 0.8, 3), at[2] + Math.cos(angle) * 1.5];
        fling(paint, 'fx-nature-husk', from, age - 0.1 - pick(seed, i + 100) * 0.15, 0.95, pickBetween(seed, i + 130, 1.6, 2.4),
          [Math.sin(angle) * speed, pickBetween(seed, i + 160, 3, 7), Math.cos(angle) * speed], 9, seed + i * 23);
      }
    },
  };
}
