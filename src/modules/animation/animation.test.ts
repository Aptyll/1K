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

describe('the runner', () => {
  it('has its own stride and blow', () => {
    const run = (seconds: number, over: Partial<UnitState>) => {
      const memories = new Memories();
      const at = (x: number) => robot({ type: 'robot-runner', role: 'runner', ...over }, x);
      memories.update({ dt: 0.1, units: [at(0)], events: [] });
      memories.update({ dt: seconds, units: [at(over.action === 'attack' ? 0 : 4.6 * seconds)], events: [] });
      return poseRobot(at(0), memories.of(at(0))).seconds;
    };
    const stride = run(0.2, { action: 'move' }) - run(0, { action: 'move' });
    expect((stride + 0.5) % 0.5).toBeCloseTo(0.2);
    // The first update already counts 0.1 s, and the first blow lands after 0.5 s.
    expect(run(0.15, { action: 'attack' })).toBeCloseTo(0.16);
    expect(run(0.4, { action: 'attack' })).toBeCloseTo(0.32);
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
  /** Plays `seconds` in small steps, and returns what is drawn at the end. */
  const play = (fallen: Fallen, seconds: number, clipLength: number | undefined = 2.4) => {
    let items = fallen.update(0, () => clipLength);
    for (let i = 0; i < Math.round(seconds * 20); i++) items = fallen.update(0.05, () => clipLength);
    return items;
  };

  it('fall where they died, then sink and disappear', () => {
    const fallen = new Fallen();
    fallen.add(robot({ hp: 0 }, 4).state);
    const [lying] = play(fallen, 3);
    expect([lying!.position[0], lying!.position[1] === 0]).toEqual([4, true]);
    expect(play(fallen, 1.2)[0]!.position[1]).toBeLessThan(0);
    expect(play(fallen, 0.6)).toHaveLength(0);
  });

  it('tip over when the model has no death clip', () => {
    const fallen = new Fallen();
    fallen.add(robot().state);
    fallen.update(0.45, () => undefined);
    expect(fallen.update(0.1, () => undefined)[0]!.pitch).toBeCloseTo(-Math.PI / 2);
  });

  it('stand in the pose they were caught in until the blast arrives', () => {
    const fallen = new Fallen();
    const pose = { name: 'move', seconds: 0.3 } as const;
    fallen.add(robot().state, 0.5, pose);
    expect(play(fallen, 0.4)[0]!.clip).toEqual(pose);
    expect(play(fallen, 0.2)[0]!.clip!.name).toBe('death');
  });

  it('all fall in a big blast, and only the oldest sink early', () => {
    const fallen = new Fallen();
    for (let id = 0; id < 150; id++) fallen.add(robot({ id }).state);
    expect(play(fallen, 2.3)).toHaveLength(150);
    const items = play(fallen, 0.5);
    expect(items).toHaveLength(150);
    expect(items.filter(({ position }) => position[1] === 0)).toHaveLength(40);
  });
});
