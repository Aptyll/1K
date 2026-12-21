import { FIELD, LAND } from '@contracts';
import type { DrawItem } from '@contracts';

/** One section of road is six strips long and repeats without a seam. SECTION in tools/art/stone_road.py. */
export const SECTION_LENGTH = 6 * LAND.stripWidth;
/** The camera sees past the end of the field, so the road runs on. */
const REACH = FIELD.halfLength + 20;

const POST_Z = FIELD.laneHalfWidth + 0.95;

/** The whole road, from past one base to past the other, with the bridge in the middle. */
export function sharedRoad(): DrawItem[] {
  const each = Math.ceil(REACH / SECTION_LENGTH);
  const items: DrawItem[] = [{ visual: 'field-bridge', position: [0, 0, 0] }];
  for (let i = -each; i < each; i++) items.push({ visual: 'field-road', position: [i * SECTION_LENGTH, 0, 0] });
  // Two posts mark each end of the bridge, and the rest follow at the same distance. They stand in the middle of strips,
  // so the front line, which rests between strips, never stops on one.
  for (let x = 1.5 * LAND.stripWidth; x < REACH; x += 2 * LAND.stripWidth) {
    for (const side of [-1, 1]) for (const z of [-POST_Z, POST_Z]) items.push({ visual: 'field-post', position: [side * x, 0, z] });
  }
  return items;
}
