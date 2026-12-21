import type { MatchEvent, UnitState } from '@contracts';
import { describe, expect, it } from 'vitest';
import { Fights, hiddenFight, offScreen } from './fights';

/** Wider at the top, as the camera sees it. */
const corners = [{ x: -20, z: -10 }, { x: 20, z: -10 }, { x: 10, z: 10 }, { x: -10, z: 10 }];

const units = [{ id: 1, side: 'robots' }, { id: 2, side: 'nature' }] as UnitState[];
const attack = (unitId: number, targetId: number): MatchEvent => ({
  type: 'unit-attacked', unitId, unitType: 'test', targetId, fromX: unitId, fromZ: 0, toX: targetId, toZ: 0, chain: [], splash: 0,
});

describe('Fights', () => {
  it('finds this side at either end of a blow, and forgets it after a while', () => {
    const fights = new Fights();
    expect(fights.read({ tick: 0, units }, [attack(1, 2), attack(2, 1)], 'robots').map(({ x }) => x)).toEqual([1, 1]);
    expect(fights.read({ tick: 40, units }, [], 'robots')).toHaveLength(2);
    expect(fights.read({ tick: 60, units }, [], 'robots')).toHaveLength(0);
  });
});

describe('offScreen', () => {
  it('follows the slanted edges of the view', () => {
    expect(offScreen({ x: 14, z: -10 }, corners)).toBeNull();
    expect(offScreen({ x: 14, z: 10 }, corners)).toBe('right');
    expect(offScreen({ x: -30, z: 0 }, corners)).toBe('left');
  });
});

describe('hiddenFight', () => {
  it('points at the fight nearest the border', () => {
    expect(hiddenFight([{ x: 50, z: 0 }, { x: 30, z: 0 }], corners, 28)).toEqual({ x: 30, z: 0, to: 'right' });
  });

  it('is quiet while any fight is in view', () => {
    expect(hiddenFight([{ x: 50, z: 0 }, { x: 0, z: 0 }], corners, 28)).toBeNull();
  });
});
