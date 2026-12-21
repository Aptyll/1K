import type { Vec3 } from '@contracts';
import { clamp01, easeOut, mix, mixVec, snapIn, span } from '../motion';
import type { Effect, EffectPlayer } from '../player';
import { AMBER, HOT } from './palette';

const PANELS = 8;
const RADIUS = 1.15;
const PANEL_HEIGHT = 0.7;
/** Metres above the ground at a panel's middle. */
const MIDDLE = 0.95;
/** Panels lean in at the top, so that the view from above still sees their faces. */
const LEAN = 0.6;
const HIT_LIFE = 0.32;
const BREAK_LIFE = 0.4;

export interface Shield {
  /** Shows a hit that came from a point. */
  hit(from: { x: number; z: number }): void;
  /** Shatters it. Nothing may be called afterwards. */
  break(): void;
}

/**
 * Eight panels that lock into a ring round a unit. Faint while nothing happens,
 * so the unit stays visible. Only the panels that take a hit light up.
 */
export function raiseShield(player: EffectPlayer, unitId: number, size = 1): Shield {
  let age = 0;
  let hits: { angle: number; at: number }[] = [];
  let center: Vec3 | undefined;

  /** Its life has no end until it breaks. */
  const effect: Effect = {
    life: Infinity,
    draw(now, { sprite, unit }) {
      age = now;
      const found = unit(unitId);
      if (found) center = [found.x, 0, found.z];
      else shatter();
      if (!center) return;
      const broken = clamp01(1 - (effect.life - now) / BREAK_LIFE);
      hits = hits.filter(({ at }) => now - at < HIT_LIFE);

      for (let i = 0; i < PANELS; i++) {
        const angle = ((i + 0.5) / PANELS) * Math.PI * 2;
        const joined = span(now, i * 0.03, i * 0.03 + 0.22);
        if (joined <= 0) continue;
        let heat = 1 - span(now, i * 0.03 + 0.18, i * 0.03 + 0.4);
        let push = 0;
        let struck = 0;
        for (const hit of hits) {
          const t = (now - hit.at) / HIT_LIFE;
          const near = clamp01(1.25 - Math.abs(Math.atan2(Math.sin(angle - hit.angle), Math.cos(angle - hit.angle))));
          struck = Math.max(struck, near * (1 - t));
          heat = Math.max(heat, struck);
          push = Math.max(push, near * (1 - t) ** 2);
        }
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const out = size * (mix(2.2, RADIUS, snapIn(joined)) - push * 0.22 + easeOut(broken) * (0.8 + (i % 3) * 0.35));
        const position: Vec3 = [center[0] + cos * out, size * (MIDDLE + broken * 0.4 * (i % 2)), center[2] + sin * out];
        const [width, height] = [size * RADIUS * 0.78 * (1 - broken * 0.6), size * PANEL_HEIGHT * (1 - broken * 0.6)];
        const facing = { right: [-sin, 0, cos], up: [-cos * Math.sin(LEAN), Math.cos(LEAN), -sin * Math.sin(LEAN)] } as const;
        if (struck > 0) {
          sprite({ shape: 'glow', position, size: [width * 1.7, height * 1.7], facing, color: HOT, rim: AMBER, opacity: struck, glow: 0.4, lift: 0.3 });
        }
        sprite({
          shape: 'plate',
          position,
          size: [width, height],
          facing,
          turn: broken * (i % 2 ? 1.4 : -1.4),
          color: mixVec(AMBER, HOT, heat),
          rim: AMBER,
          opacity: mix(0.4, 1, Math.max(heat, broken > 0 ? 0.8 : 0)) * joined * (1 - broken),
          glow: 0.5,
          line: 0.05 * size,
        });
      }
    },
  };
  const shatter = () => void (effect.life = Math.min(effect.life, age + BREAK_LIFE));
  player.play(effect, { priority: 'event' });

  return {
    hit: ({ x, z }) => void (center && hits.push({ angle: Math.atan2(z - center[2], x - center[0]), at: age })),
    break: shatter,
  };
}
