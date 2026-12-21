import { FIELD, LAND, borderX, isBridge, stripCentreX } from '@contracts';
import type { DrawItem } from '@contracts';
import plants from './plants.json';

/** The placeholder ground of the battlefield module still lies at 0, so ours sits just above it. */
const LIFT = 0.05;
const YARD_Z = (FIELD.laneHalfWidth + 1 + FIELD.halfWidth) / 2;

/** Everything on the land nature holds, when robots hold `border` strips. */
export function natureLand(border: number): DrawItem[] {
  const items: DrawItem[] = [];
  for (let strip = border; strip < LAND.strips; strip++) {
    const centre = stripCentreX(strip);
    if (isBridge(strip)) {
      items.push({ visual: 'nature-bridge', position: [centre, LIFT, 0] });
      continue;
    }
    items.push({ visual: 'nature-strip', position: [centre, LIFT, 0] });
    for (const [visual, x, z, heading, scale] of plants[strip % plants.length] as [string, number, number, number, number][]) {
      items.push({ visual, position: [centre + x, LIFT, z], heading, scale });
    }
  }
  // The valley floor ends in a cliff on each side of the bridge.
  const gorge = (LAND.bridgeStrips / 2) * LAND.stripWidth;
  for (const [edge, heading] of [[-gorge, Math.PI], [gorge, 0]] as const) {
    const stripBehind = edge < 0 ? edge - LAND.stripWidth : edge;
    if (stripBehind < borderX(border)) continue;
    for (const z of [-YARD_Z, YARD_Z]) items.push({ visual: 'nature-bank', position: [edge, LIFT, z], heading });
  }
  return items;
}
