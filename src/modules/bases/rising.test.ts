import { buildingPose } from '@contracts';
import type { BuildingState } from '@contracts';
import { expect, it } from 'vitest';
import { RisingBuildings } from './rising';

const building = (level: 1 | 2 | 3): BuildingState => ({ id: 1, type: 'robot-tank-foundry', role: 'tank', side: 'robots', plot: 6, level } as BuildingState);

it('springs a new building up from nothing, a little too far, and settles', () => {
  const rising = new RisingBuildings();
  rising.update([{ type: 'building-placed', building: building(1) }], 10);
  const { scale } = buildingPose(building(1));
  expect(rising.moment(building(1), 10)?.scale).toBeCloseTo(0);
  expect(rising.moment(building(1), 10.35)?.scale).toBeGreaterThan(scale);
  expect(rising.moment(building(1), 10.6)?.scale).toBeCloseTo(scale);
  rising.update([], 11);
  expect(rising.moment(building(1), 11)).toBeNull();
});

it('grows an upgraded building from its old size, and its new part from nothing', () => {
  const rising = new RisingBuildings();
  rising.update([{ type: 'building-upgraded', building: building(3) }], 10);
  const first = rising.moment(building(3), 10);
  expect(first?.scale).toBeCloseTo(buildingPose(building(2)).scale);
  expect(first?.part).toBeCloseTo(0);
  expect(first?.tint[0]).toBeGreaterThan(1.5);
});

it('forgets everything when a new match starts', () => {
  const rising = new RisingBuildings();
  rising.update([{ type: 'building-placed', building: building(1) }], 10);
  rising.clear();
  expect(rising.moment(building(1), 10.1)).toBeNull();
});
