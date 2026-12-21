import { FIELD, PLOT_COUNT, buildingPose } from '@contracts';
import { expect, test } from 'vitest';
import { groundShade } from './ground-shade';

const shadeOf = (plot: number, level: 1 | 2 | 3 = 3) => groundShade(plot, buildingPose({ plot, side: 'robots', level }));

test('the shade holds still, and differs from plot to plot', () => {
  expect(shadeOf(3)).toEqual(shadeOf(3));
  const offsets = (plot: number) => shadeOf(plot).map(({ position }) => position[0] - buildingPose({ plot, side: 'robots', level: 3 }).position[0]);
  expect(offsets(3)).not.toEqual(offsets(5));
});

test('the shade reaches past the foot of the largest building, and never onto the road', () => {
  for (let plot = 0; plot < PLOT_COUNT; plot++) {
    const shade = shadeOf(plot);
    const [x] = buildingPose({ plot, side: 'robots', level: 3 }).position;
    expect(Math.max(...shade.map(({ position, size }) => position[0] + size[0] / 2)) - x).toBeGreaterThan(2.75);
    for (const { position, size } of shade) {
      expect(Math.abs(position[2]) - Math.max(...size) / 2, `plot ${plot}`).toBeGreaterThan(FIELD.laneHalfWidth - 0.001);
    }
  }
});

test('the shade grows with the building', () => {
  expect(shadeOf(0, 3)[0]!.size[0]).toBeGreaterThan(shadeOf(0, 1)[0]!.size[0]);
});
