import type { DrawItem, Sprite } from '@contracts';
import { describe, expect, it } from 'vitest';
import type { Effect } from '../player';
import { blast, bud, burst, dart, fall, heal, lob, nick, scatter, shieldHit, sweep, wilt } from './effects';

const make = (detail: number): Record<string, Effect> => ({
  nick: nick([0, 1, 0], 1, 7),
  sweep: sweep([0, 1, 0], 1, 4, 7, detail),
  blast: blast([0, 2, 0], [-1, 2, 0.5], 35, 7, detail),
  shieldHit: shieldHit([0, 2, 0]),
  dart: dart([0, 3, 0], [6, 1, 2]),
  lob: lob([6, 1, 2], [-3, 0, -1], 1, 1.6, 7, detail, true),
  burst: burst([0, 0, 0], 1, 1.6, 7, detail),
  scatter: scatter([0, 0, 0], 1, 1.6, 7),
  heal: heal(() => [0, 0, 0], 1, 7, detail),
  bud: bud([0, 0, 0], 1, 7, detail),
  wilt: wilt(['nature-grove', 'nature-grove-2'], {}, [0, 0, 0], 7, detail),
  fall: fall([0, 0, 0], 1, 7, detail),
});
const [FULL, LEAST] = [make(1), make(0.35)];

function drawnAt(effect: Effect, age: number): { solids: DrawItem[]; sprites: Sprite[] } {
  const [solids, sprites]: [DrawItem[], Sprite[]] = [[], []];
  effect.draw(age, { solid: (item) => void solids.push(item), sprite: (sprite) => void sprites.push(sprite), unit: () => undefined });
  return { solids, sprites };
}

describe.each(Object.keys(FULL))('%s', (name) => {
  const effect = FULL[name]!;

  it('never draws a piece inside out', () => {
    for (let age = 0; age <= effect.life; age += 0.01) {
      for (const { scale = 1 } of drawnAt(effect, age).solids) expect(scale).toBeGreaterThanOrEqual(0);
    }
  });

  it('has shrunk and faded away by the end, so nothing pops out of view', () => {
    const { solids, sprites } = drawnAt(effect, effect.life - 1e-3);
    for (const { scale = 1 } of solids) expect(scale).toBeLessThan(0.05);
    for (const { opacity = 1 } of sprites) expect(opacity).toBeLessThan(0.05);
  });

  it('draws fewer or as many pieces in a crowd', () => {
    const most = (which: Effect) => Math.max(...Array.from({ length: 20 }, (_, i) => drawnAt(which, (i / 20) * which.life).solids.length));
    expect(most(LEAST[name]!)).toBeLessThanOrEqual(most(effect));
  });

  it('looks the same every time', () => {
    expect(drawnAt(effect, effect.life / 3)).toEqual(drawnAt(effect, effect.life / 3));
  });
});
