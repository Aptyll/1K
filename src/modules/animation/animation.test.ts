import type { MatchEvent, UnitState, UnitView } from '@contracts';
import { describe, expect, it } from 'vitest';
import { Memories } from './memory';
import { poseRobot } from './robots';
import { attackSeconds } from './timing';

const clip = { length: 1.2, contact: 0.5 };

function robot(over: Partial<UnitState> = {}, x = 0): UnitView {
  const state: UnitState = { id: 1, type: 'robot-tank', role: 'tank', side: 'robots', ownerId: 'a', x, z: 0, dirX: 1, dirZ: 0, hp: 10, maxHp: 10, action: 'move', order: 'march', goal: null, ...over };
  return { state, x, z: 0 };
}
const attacked: MatchEvent = { type: 'unit-attacked', unitId: 1, unitType: 'robot-tank', targetId: 2, chain: [], splash: 0, fromX: 0, fromZ: 0, toX: 1, toZ: 0 };

describe('attack timing', () => {
  it('lands the blow when the rules report the hit', () => {
    expect(attackSeconds(clip, 0, 2)).toBeCloseTo(0.5);
    expect(attackSeconds(clip, 0, 0.8)).toBeCloseTo(0.5);
  });

  it('starts the wind-up early enough for the next blow', () => {
    expect(attackSeconds(clip, 1.0, 2)).toBeNull();
    expect(attackSeconds(clip, 1.6, 2)).toBeCloseTo(0.1);
    expect(attackSeconds(clip, 1.85, 2)).toBeCloseTo(0.35);
  });

  it('holds the wind-up when the next blow is late, instead of striking nothing', () => {
    expect(attackSeconds(clip, 5, 2)).toBeLessThan(clip.contact);
  });

  it('speeds up smoothly for units that attack faster than the clip', () => {
    expect(attackSeconds(clip, 0.7999, 0.8)).toBeCloseTo(0.5, 2);
  });
});

describe('unit memory', () => {
  it('drives the march by distance, so a unit that stands still does not walk', () => {
    const memories = new Memories();
    memories.update({ dt: 0.1, units: [robot({}, 0)], events: [] });
    const before = poseRobot(robot({}, 0), memories.of(robot({}, 0))).seconds;
    memories.update({ dt: 0.1, units: [robot({}, 0)], events: [] });
    expect(poseRobot(robot({}, 0), memories.of(robot({}, 0))).seconds).toBeCloseTo(before);
    memories.update({ dt: 0.1, units: [robot({}, 0.155)], events: [] });
    const after = poseRobot(robot({}, 0.155), memories.of(robot({}, 0.155))).seconds;
    expect((after - before + 1) % 1).toBeCloseTo(0.1);
  });

  it('learns the attack rhythm and forgets units that are gone', () => {
    const memories = new Memories();
    const unit = robot({ action: 'attack' });
    memories.update({ dt: 0.1, units: [unit], events: [attacked] });
    for (let i = 0; i < 15; i++) memories.update({ dt: 0.1, units: [unit], events: i === 14 ? [attacked] : [] });
    expect(memories.of(unit).attackInterval).toBeCloseTo(1.5);
    expect(memories.of(unit).sinceAttack).toBe(0);
    memories.update({ dt: 0.1, units: [], events: [] });
    expect(memories.of(unit).sinceAttack).toBe(Infinity);
  });

  it('lets a unit without orders stand idle', () => {
    const memories = new Memories();
    const unit = robot({ action: 'idle' });
    expect(poseRobot(unit, memories.of(unit)).clip).toBe('idle');
  });

  it('notices damage', () => {
    const memories = new Memories();
    memories.update({ dt: 0.1, units: [robot()], events: [] });
    memories.update({ dt: 0.1, units: [robot({ hp: 6 })], events: [] });
    expect(memories.of(robot({ hp: 6 })).sinceHit).toBe(0);
  });
});
