import { expect, test } from 'vitest';
import { FIELD } from '@contracts';
import type { BuildingState, MatchEvent } from '@contracts';
import { attackedAt } from './alerts';
import { Projection } from './picking';

const projection = new Projection({ eye: [0, 30, 30], target: [0, 0, 0], fovY: 0.6 }, 1600, 900);
const at = (event: MatchEvent) => attackedAt(event, { id: 'me', side: 'robots' }, (id) => id === 1, projection);
const hit = (targetId: number, toX: number): MatchEvent =>
  ({ type: 'unit-attacked', unitId: 9, unitType: 'nature-tank', targetId, fromX: 0, fromZ: 0, toX, toZ: 2, chain: [], splash: 0 });
const building = (ownerId: string, plot: number): MatchEvent => ({ type: 'building-hit', damage: 1, building: { ownerId, plot } as BuildingState });

test('an attack on your own units or buildings counts only out of view', () => {
  expect(at(hit(1, 50))).toEqual({ x: 50, z: 2 });
  expect(at(hit(1, 0))).toBeNull();
  expect(at(hit(2, 50))).toBeNull();
  expect(at(building('me', 0))).not.toBeNull();
  expect(at(building('ally', 0))).toBeNull();
});

test('a hit on your core always counts', () => {
  expect(at({ type: 'base-hit', side: 'robots', damage: 1 })).toEqual({ x: -FIELD.baseX, z: 0 });
  expect(at({ type: 'base-hit', side: 'nature', damage: 1 })).toBeNull();
});
