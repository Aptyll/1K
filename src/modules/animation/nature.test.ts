import type { UnitState, UnitView } from '@contracts';
import { describe, expect, it } from 'vitest';
import type { UnitMemory } from './memory';
import { poseNature } from './nature';

function creature(action: UnitState['action'], type = 'nature-tank'): UnitView {
  const state: UnitState = { id: 1, type, side: 'nature', x: 0, z: 0, dirX: -1, dirZ: 0, hp: 10, maxHp: 10, action, role: 'tank', ownerId: 'a', order: 'march', goal: null };
  return { state, x: 0, z: 0 };
}
const memory = (over: Partial<UnitMemory> = {}): UnitMemory => ({
  distance: 0, sinceAction: 60, sinceAttack: Infinity, attackInterval: 2, sinceHit: Infinity, seed: 0, age: 0, ...over,
});

describe('nature motion', () => {
  it('takes one full stride for each 1.889 m walked', () => {
    const at = (distance: number) => poseNature(creature('move'), memory({ distance })).seconds;
    expect(at(1.889 / 2)).toBeCloseTo(0.45);
    expect(at(1.889 * 4.25)).toBeCloseTo(0.225);
  });

  it('lands the horns when the rules report the hit', () => {
    expect(poseNature(creature('attack'), memory({ sinceAttack: 0 }))).toMatchObject({ clip: 'attack', seconds: 0.452 });
  });

  it('lets go of the burr when the rules report the shot', () => {
    expect(poseNature(creature('attack', 'nature-shooter'), memory({ sinceAttack: 0 }))).toMatchObject({ clip: 'attack', seconds: 0.467 });
  });

  it('winds up before the first blow of a fight', () => {
    const { clip, seconds } = poseNature(creature('attack'), memory({ sinceAction: 0.25 }));
    expect(clip).toBe('attack');
    expect(seconds).toBeGreaterThan(0.1);
    expect(seconds).toBeLessThan(0.452);
  });

  it('passes from the attack to idle without a jump, and always gives a usable time', () => {
    expect(poseNature(creature('attack'), memory({ sinceAttack: 0.816, attackInterval: 3 })).clip).toBe('idle');
    expect(poseNature(creature('attack'), memory({ sinceAttack: 0.816, attackInterval: 3 })).seconds).toBeCloseTo(0, 2);
    for (const action of ['idle', 'move', 'attack'] as const) {
      for (const sinceAttack of [0, 0.3, 1, 2.7, 9, Infinity]) {
        const { seconds, lean } = poseNature(creature(action), memory({ sinceAttack }));
        expect(Number.isFinite(seconds)).toBe(true);
        expect(Number.isFinite(lean)).toBe(true);
      }
    }
  });

  it('rocks back from a blow, swings past upright and settles', () => {
    const lean = (sinceHit: number) => poseNature(creature('move'), memory({ sinceHit })).lean!;
    expect(lean(0)).toBeCloseTo(0);
    expect(lean(0.08)).toBeLessThan(-0.05);
    expect(lean(0.35)).toBeGreaterThan(0);
    expect(Math.abs(lean(0.95))).toBeLessThan(0.001);
  });
});
