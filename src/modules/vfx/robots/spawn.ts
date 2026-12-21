import type { UnitState } from '@contracts';
import { headingOf } from '@contracts';
import { easeIn, easeOut, mix, snapIn, span } from '../motion';
import type { EffectPlayer } from '../player';
import { AMBER, HOT } from './palette';

const LIFE = 0.85;
/** When the last part is on and the unit is finished. */
const DONE = 0.58;
const HEIGHT = 2;
const WIDTH = 1.7;

/** Assembly: a square pad marks the spot, a frame scans upwards, and panels fly in and lock on. */
export function robotSpawn(player: EffectPlayer, unit: Readonly<UnitState>): void {
  const count = Math.round(6 * player.detail());
  const panels = Array.from({ length: count }, (_, i) => ({
    angle: ((i + 0.5) / count) * Math.PI * 2,
    height: mix(0.4, 1.7, i / Math.max(1, count - 1)),
    start: 0.08 + (i / count) * 0.24,
    roll: player.random(-1.5, 1.5),
  }));
  player.play({
    life: LIFE,
    draw(age, { sprite, solid, unit: find }) {
      const now = find(unit.id) ?? unit;
      const fade = 1 - span(age, DONE, LIFE);

      const pad = mix(3, 2, snapIn(span(age, 0, 0.16)));
      sprite({ shape: 'brackets', position: [unit.x, 0.05, unit.z], size: [pad, pad], facing: 'ground', color: AMBER, opacity: 0.85 * fade, glow: 0.2, line: 0.12, portion: 0.55 });

      const rise = span(age, 0.08, DONE);
      if (rise > 0 && rise < 1) {
        const y = mix(0.1, HEIGHT, rise);
        sprite({ shape: 'plate', position: [now.x, y, now.z], size: [WIDTH, WIDTH], facing: 'ground', color: AMBER, opacity: 0.35, glow: 0.7, line: 0.09 });
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          sprite({
            shape: 'streak',
            position: [now.x + (x * WIDTH) / 2, y / 2, now.z + (z * WIDTH) / 2],
            size: [y, 0.09],
            facing: { along: [0, 1, 0] },
            color: HOT,
            rim: AMBER,
            opacity: 0.6,
            glow: 0.4,
          });
        }
      }

      for (const { angle, height, start, roll } of panels) {
        const t = span(age, start, start + 0.24);
        if (t <= 0 || t >= 1) continue;
        const out = mix(1.9, 0.3, easeIn(t));
        solid({
          visual: 'fx-robot-panel',
          position: [now.x + Math.cos(angle) * out, height + (1 - t) * 0.5, now.z + Math.sin(angle) * out],
          heading: headingOf(Math.cos(angle), Math.sin(angle)),
          pitch: Math.PI / 2,
          roll: roll * (1 - t),
          scale: easeOut(t),
        });
      }

      const flash = 1 - span(age, DONE, DONE + 0.12);
      if (age >= DONE && flash > 0) {
        sprite({ shape: 'glow', position: [now.x, 1.2, now.z], size: [2, 2], color: HOT, rim: AMBER, opacity: 0.6 * flash, glow: 0.7, lift: 1 });
      }
    },
  }, { priority: 'event' });
}
