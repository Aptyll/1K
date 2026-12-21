import { plotPosition, sideSign } from '@contracts';
import type { BuildingState, UnitState, Vec3 } from '@contracts';
import { clamp01, easeOut, mix, span, tossed } from '../motion';
import type { EffectPlayer } from '../player';
import { AMBER, AMBER_HOT, sizeOf } from './palette';

const LIFE = 0.95;

/** The heart flares and goes out, and a couple of loose parts fly off. The animation module lets the body itself fall. */
export function robotDeath(player: EffectPlayer, unit: Readonly<UnitState>): void {
  const size = sizeOf(unit);
  fallApart(player, unit, size, 2 * player.detail() * Math.sqrt(size));
}

/** Nothing is left of a building, so it breaks up completely. */
export function robotBuildingLost(player: EffectPlayer, { side, plot }: Readonly<BuildingState>): void {
  fallApart(player, { ...plotPosition(plot), dirX: -sideSign(side), dirZ: 0 }, 2.8, 10, 1.6);
}

/** `width` is how far from the middle the pieces start, for something wider than a unit. */
function fallApart(player: EffectPlayer, unit: Pick<UnitState, 'x' | 'z' | 'dirX' | 'dirZ'>, size: number, parts: number, width = 0.25): void {
  const count = Math.max(1, Math.round(parts));
  const turn = player.random(0, Math.PI * 2);
  const pieces = Array.from({ length: count }, (_, i) => {
    const angle = turn + (i / count) * Math.PI * 2 + player.random(-0.3, 0.3);
    const speed = player.random(0.7, 2) * Math.sqrt(size);
    return {
      visual: i % 3 === 2 ? 'fx-robot-strut' : 'fx-robot-panel',
      from: [unit.x + Math.cos(angle) * width, player.random(0.6, 1.6) * size, unit.z + Math.sin(angle) * width] as Vec3,
      // Thrown back the way it came, so the front of the fight stays clear.
      velocity: [Math.cos(angle) * speed - unit.dirX * 0.8, player.random(2, 5.5), Math.sin(angle) * speed - unit.dirZ * 0.8] as Vec3,
      heading: player.random(0, Math.PI * 2),
      spin: player.random(-14, 14),
      scale: player.random(0.9, 1.35) * size,
      gone: player.random(0.7, LIFE),
    };
  });
  const heart: Vec3 = [unit.x, 1.1 * size, unit.z];

  player.play({
    life: LIFE,
    draw(age, { sprite, solid }) {
      const flash = 1 - span(age, 0, 0.14);
      if (flash > 0) {
        sprite({ shape: 'glow', position: heart, size: [size * 2.6, size * 2.6], color: AMBER_HOT, rim: AMBER, opacity: flash, glow: 0.5, lift: 1 });
      }
      // Shuts to a line and then nothing, like a screen switched off.
      const out = span(age, 0.08, 0.36);
      if (out < 1) {
        const shut = clamp01(out * 1.6);
        sprite({ shape: 'plate', position: heart, size: [size * mix(0.5, 1.2, shut), size * mix(0.5, 0.05, easeOut(shut))], color: AMBER_HOT, rim: AMBER, opacity: 1 - span(out, 0.6, 1), glow: 0.2, line: 1, lift: 1 });
      }
      for (const { visual, from, velocity, heading, spin, scale, gone } of pieces) {
        const { position, resting } = tossed(from, velocity, age, 0.07 * scale);
        const airborne = resting ? 0 : clamp01((position[1] - 0.07 * scale) * 1.5);
        solid({
          visual,
          position,
          heading: heading + spin * 0.03,
          pitch: spin * age * airborne,
          roll: spin * 0.6 * age * airborne,
          scale: scale * (1 - span(age, gone - 0.2, gone)),
        });
      }
    },
  }, { priority: 'event' });
}
