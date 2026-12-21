import { FIELD, LAND, isBridge, stripCentreX } from '@contracts';
import type { DrawItem } from '@contracts';

/** The battlefield's placeholder ground lies at 0, so ours sits just above it. Set to 0 once that is gone. */
const LIFT = 0.07;
const TREE_Z = -18.4;

/** The robots' ground when they hold this many strips, counted from the left. */
export function robotLand(border: number): DrawItem[] {
  const items: DrawItem[] = [];
  const put = (visual: string, x: number, z = 0, heading = 0) => items.push({ visual, position: [x, LIFT, z], heading });

  for (let x = stripCentreX(-1); x > -FIELD.halfLength - LAND.stripWidth / 2; x -= LAND.stripWidth) put('robot-apron', x);
  for (let strip = 0; strip < border; strip++) {
    const x = stripCentreX(strip);
    put('robot-road', x);
    put(isBridge(strip) ? 'robot-deck' : 'robot-yard', x);
    if (strip % 2 === 1 && !isBridge(strip)) put('robot-tree', x + 1.3, TREE_Z);
    // Land beside the gorge ends in a retaining wall.
    if (!isBridge(strip) && isBridge(strip + 1)) put('robot-rim', x + LAND.stripWidth / 2);
    if (!isBridge(strip) && isBridge(strip - 1)) put('robot-rim', x - LAND.stripWidth / 2, 0, Math.PI);
  }
  return items;
}
