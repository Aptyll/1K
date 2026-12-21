import { FIELD, LAND, PLOT_COUNT, PLOT_Z, borderX, isBridge, plotPosition, plotStrip } from '@contracts';
import { expect, test } from 'vitest';
import { natureLand } from './land';

const START = LAND.strips / 2;
const isGround = (visual: string) => /bank|moss/.test(visual);

test('nothing of nature stands on land it does not hold', () => {
  for (let border = 0; border <= LAND.strips; border++) {
    for (const item of natureLand(border)) if (!isGround(item.visual)) expect(item.position[0]).toBeGreaterThan(borderX(border) - 0.2);
  }
});

test('a bank ends the land on each side of the bridge', () => {
  expect(natureLand(START).filter((item) => item.visual === 'nature-bank')).toHaveLength(2);
  expect(natureLand(0).filter((item) => item.visual === 'nature-bank')).toHaveLength(4);
  expect(natureLand(LAND.strips)).toHaveLength(0);
});

test('plants stand off the lane and the building plots', () => {
  for (const { visual, position } of natureLand(0).filter((item) => !isGround(item.visual))) {
    expect(Math.abs(position[2]), visual).toBeGreaterThan(FIELD.laneHalfWidth + 1);
    expect(Math.abs(position[2]), visual).toBeLessThan(FIELD.halfWidth);
    for (let plot = 0; plot < PLOT_COUNT; plot++) {
      if (isBridge(plotStrip(plot))) continue;
      const { x, z } = plotPosition(plot);
      const inside = Math.abs(position[0] - x) < 2.75 && Math.abs(position[2] - z) < 2;
      expect(inside, `${visual} on plot ${plot} (z ${PLOT_Z.join()})`).toBe(false);
    }
  }
});
