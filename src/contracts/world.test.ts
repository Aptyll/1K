import { expect, test } from 'vitest';
import { FIELD, LAND, PLOT_Z, gorgeEdgeX } from '@contracts';

test('the gorge stays clear of the building plots beside the bridge', () => {
  const nearestPlot = ((LAND.bridgeStrips + 1) / 2) * LAND.stripWidth - 5.5 / 2;
  for (let z = Math.min(...PLOT_Z) - 2; z <= FIELD.halfWidth; z += 0.5) {
    for (const bank of [-1, 1] as const) {
      const x = gorgeEdgeX(z, bank) * bank;
      expect(x).toBeGreaterThan(5.2);
      expect(x).toBeLessThan(nearestPlot);
    }
  }
});

test('one bank is the other turned half way round', () => {
  expect(gorgeEdgeX(12, 1)).toBeCloseTo(-gorgeEdgeX(-12, -1));
});
