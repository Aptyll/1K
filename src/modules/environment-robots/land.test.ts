import { describe, expect, it } from 'vitest';
import { LAND, borderX, stripCentreX } from '@contracts';
import { robotLand } from './land';

const placed = (border: number, visual: string) =>
  robotLand(border).filter((item) => item.visual === visual).map((item) => item.position[0]);

describe('robot land', () => {
  it('lays road on every strip up to the border and none beyond it', () => {
    for (let border = 0; border <= LAND.strips; border++) {
      const road = placed(border, 'robot-road');
      expect(road).toEqual(Array.from({ length: border }, (_, strip) => stripCentreX(strip)));
      for (const item of robotLand(border)) expect(item.position[0]).toBeLessThanOrEqual(Math.max(borderX(border), borderX(0)));
    }
  });

  it('leaves the bridge strips open, with a wall on each bank the robots hold', () => {
    const gorge = (LAND.bridgeStrips / 2) * LAND.stripWidth;
    expect(placed(LAND.strips, 'robot-deck')).toEqual([-gorge / 2, gorge / 2]);
    expect(placed(LAND.strips, 'robot-rim')).toEqual([-gorge, gorge]);
    expect(placed(LAND.strips / 2, 'robot-rim')).toEqual([-gorge]);
    expect(placed(1, 'robot-rim')).toEqual([]);
  });
});
