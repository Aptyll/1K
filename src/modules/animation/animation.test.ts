import type { MatchEvent, UnitState, UnitView } from '@contracts';
import { describe, expect, it } from 'vitest';
import { Crossfades } from './crossfade';
import { Fallen } from './fallen';
import { Memories } from './memory';
import { poseRobot } from './robots';
import { attackSeconds, firstBlowSeconds } from './timing';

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

describe('the strike', () => {
  it('moves through every moment up to the hit, with no jump as it lands', () => {
    const interval = 1.5;
    let last = attackSeconds(clip, interval - 0.45, interval) ?? 0;
    for (let t = interval - 0.44; t < interval; t += 0.01) {
      const now = attackSeconds(clip, t, interval) ?? 0;
      expect(now - last).toBeCloseTo(0.01);
      last = now;
    }
    expect(clip.contact - last).toBeLessThan(0.02);
  });
});

describe('first blow of a fight', () => {
  it('winds up and strikes during the delay in the rules, and is held ready if the hit is late', () => {
    expect(firstBlowSeconds(clip, 0)).toBe(0);
    expect(firstBlowSeconds(clip, 0.25)).toBeCloseTo(0.25);
    expect(firstBlowSeconds(clip, 0.5)).toBeCloseTo(clip.contact);
    expect(firstBlowSeconds(clip, 3)).toBeCloseTo(0.4);
  });

  it('is told apart from the later ones', () => {
    const memories = new Memories();
    memories.update({ dt: 0.1, units: [robot()], events: [] });
    const unit = robot({ action: 'attack' });
    memories.update({ dt: 0.1, units: [unit], events: [] });
    memories.update({ dt: 0.1, units: [unit], events: [] });
    expect(poseRobot(unit, memories.of(unit)).seconds).toBeCloseTo(0.1);
    memories.update({ dt: 0.1, units: [unit], events: [attacked] });
    expect(poseRobot(unit, memories.of(unit)).seconds).toBeCloseTo(0.5);
  });
});

describe('crossfades', () => {
  it('fades out the clip a unit leaves, then stops', () => {
    const fades = new Crossfades();
    expect(fades.next(1, { name: 'move', seconds: 0.3 }, 0.05)).toBeUndefined();
    expect(fades.next(1, { name: 'attack', seconds: 0 }, 0.05)).toEqual({ name: 'move', seconds: 0.3, weight: 1 });
    const later = fades.next(1, { name: 'attack', seconds: 0.05 }, 0.075);
    expect(later?.weight).toBeCloseTo(0.5);
    expect(fades.next(1, { name: 'attack', seconds: 0.1 }, 0.1)).toBeUndefined();
  });
});

describe('fallen units', () => {
  it('fall where they died, then sink and disappear', () => {
    const fallen = new Fallen();
    fallen.add(robot({ hp: 0 }, 4).state);
    const first = fallen.update(2.4, () => 2.4)[0]!;
    expect(first.position).toEqual([4, -0, 0]);
    expect(fallen.update(1.7, () => 2.4)).toHaveLength(1);
    expect(fallen.update(1, () => 2.4)[0]!.position[1]).toBeLessThan(0);
    expect(fallen.update(0.1, () => 2.4)).toHaveLength(0);
  });

  it('tip over when the model has no death clip', () => {
    const fallen = new Fallen();
    fallen.add(robot().state);
    fallen.update(0.45, () => undefined);
    expect(fallen.update(0.1, () => undefined)[0]!.pitch).toBeCloseTo(-Math.PI / 2);
  });
});
