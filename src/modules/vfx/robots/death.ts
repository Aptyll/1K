import type { UnitState, Vec3 } from '@contracts';
import { clamp01, easeOut, mix, span, tossed } from '../motion';
import type { EffectPlayer } from '../player';
import { AMBER, EMBER, HOT, SMOKE } from './palette';

const LIFE = 1.05;

/** Comes apart: its light bursts and goes out, and its panels drop, slide and vanish. */
export function robotDeath(player: EffectPlayer, unit: Readonly<UnitState>): void {
  // A stand-in for size, until visuals say how big they are.
  const size = Math.min(2, Math.max(0.9, Math.sqrt(unit.maxHp / 60)));
  const count = Math.round(8 * player.detail() * Math.sqrt(size));
  const turn = player.random(0, Math.PI * 2);
  const pieces = Array.from({ length: count }, (_, i) => {
    const angle = turn + (i / count) * Math.PI * 2 + player.random(-0.3, 0.3);
    const speed = player.random(1.4, 3.2) * Math.sqrt(size);
    return {
      visual: i % 3 === 2 ? 'fx-robot-strut' : 'fx-robot-panel',
      from: [unit.x + Math.cos(angle) * 0.25, player.random(0.6, 1.6) * size, unit.z + Math.sin(angle) * 0.25] as Vec3,
      // Thrown back the way it came, so the front of the fight stays clear.
      velocity: [Math.cos(angle) * speed - unit.dirX * 1.6, player.random(1.5, 5), Math.sin(angle) * speed - unit.dirZ * 1.6] as Vec3,
      heading: player.random(0, Math.PI * 2),
      spin: player.random(-14, 14),
      scale: player.random(0.75, 1.15) * size,
      gone: player.random(0.75, LIFE),
    };
  });
  const heart: Vec3 = [unit.x, size, unit.z];

  player.play({
    life: LIFE,
    draw(age, { sprite, solid }) {
      const smoke = span(age, 0.02, 0.5);
      if (smoke < 1) {
        sprite({ shape: 'glow', position: [heart[0], heart[1] + smoke * 0.8, heart[2]], size: [size * mix(1.6, 2.6, smoke), size * mix(1.6, 2.4, smoke)], color: SMOKE, opacity: 0.55 * (1 - smoke), glow: 0 });
      }
      const shock = span(age, 0, 0.3);
      if (shock < 1) {
        const width = size * mix(0.8, 2.6, easeOut(shock));
        sprite({ shape: 'frame', position: [heart[0], 0.05, heart[2]], size: [width, width], facing: 'ground', color: AMBER, rim: EMBER, opacity: 0.8 * (1 - shock), glow: 0.3, line: 0.16 * (1 - shock) });
      }
      const flash = 1 - span(age, 0, 0.14);
      if (flash > 0) {
        sprite({ shape: 'glow', position: heart, size: [size * 2.4, size * 2.4], color: HOT, rim: AMBER, opacity: flash, glow: 0.5, lift: 1 });
      }
      // The heart outlives the body for a moment, then goes out like a switched-off screen.
      const out = span(age, 0.1, 0.42);
      if (out < 1) {
        const shut = clamp01(out * 1.6);
        sprite({ shape: 'plate', position: heart, size: [size * mix(0.5, 1.1, shut), size * mix(0.5, 0.03, easeOut(shut))], color: HOT, rim: AMBER, opacity: 1 - span(out, 0.6, 1), glow: 0.2, lift: 1 });
      }
      for (const { visual, from, velocity, heading, spin, scale, gone } of pieces) {
        const { position, resting } = tossed(from, velocity, age, 0.07 * scale);
        const airborne = resting ? 0 : clamp01((position[1] - 0.07) * 1.5);
        solid({
          visual,
          position,
          heading: heading + (resting ? 0 : spin * 0.1 * age),
          pitch: spin * age * airborne,
          roll: spin * 0.6 * age * airborne,
          scale: scale * (1 - span(age, gone - 0.2, gone)),
        });
      }
    },
  }, { priority: 'event' });
}
