import { FIELD, PLOT_COUNT, gorgeEdgeX, isBridge, plotPosition, plotStrip } from '@contracts';
import { expect, test } from 'vitest';
import { LAND_ITEMS } from './land';

const plants = LAND_ITEMS.filter((item) => item.visual !== 'field-meadow').map(({ visual, position: [x, , z], scale = 1 }) => {
  return { visual, x, z, scale, tree: visual.includes('tree') };
});
/** Metres from the middle to the farthest leaf or stone, at scale 1. */
const REACH: Record<string, number> = { 'field-shrub': 1.65, 'field-rock': 1.4, 'field-rock-small': 0.8 };

test('nothing grows on the road or in the river', () => {
  for (const { visual, x, z, scale, tree } of plants) {
    expect(Math.abs(z), visual).toBeGreaterThan(FIELD.laneHalfWidth + 1.5);
    const bank = x < 0 ? -1 : 1;
    const reach = tree ? 1 : REACH[visual]! * scale;
    expect((x - gorgeEdgeX(z, bank)) * bank, `${visual} at ${x}, ${z}`).toBeGreaterThan(reach);
  }
});

test('building plots stay clear', () => {
  for (const { visual, x, z, scale, tree } of plants) {
    const reach = tree ? 1 : REACH[visual]! * scale;
    for (let plot = 0; plot < PLOT_COUNT; plot++) {
      if (isBridge(plotStrip(plot))) continue;
      const at = plotPosition(plot);
      const gap = Math.hypot(Math.max(0, Math.abs(x - at.x) - 2.75), Math.max(0, Math.abs(z - at.z) - 2));
      expect(gap, `${visual} at ${x}, ${z} on plot ${plot}`).toBeGreaterThanOrEqual(reach - 0.05);
    }
  }
});

test('trees never stand between the camera and the fight', () => {
  for (const { x, z } of plants.filter((plant) => plant.tree)) {
    expect(z).toBeLessThan(-FIELD.laneHalfWidth);
    if (Math.abs(x) < FIELD.baseX) expect(z).toBeLessThan(-17);
  }
});

test('both banks are the same', () => {
  expect(plants.filter((plant) => plant.x > 0)).toHaveLength(plants.length / 2);
});
