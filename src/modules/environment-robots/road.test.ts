import { FIELD, LAND } from '@contracts';
import { expect, it } from 'vitest';
import { SECTION_LENGTH, sharedRoad } from './road';

const starts = sharedRoad()
  .filter((item) => item.visual === 'field-road')
  .map((item) => item.position[0])
  .sort((a, b) => a - b);

it('covers the whole field without a gap or an overlap', () => {
  expect(starts[0]).toBeLessThanOrEqual(-FIELD.halfLength);
  expect(starts.at(-1)! + SECTION_LENGTH).toBeGreaterThanOrEqual(FIELD.halfLength);
  for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBe(SECTION_LENGTH);
});

it('keeps its posts in the middle of the strips, the same on both sides', () => {
  const posts = sharedRoad().filter((item) => item.visual === 'field-post').map((item) => item.position);
  for (const [x, , z] of posts) {
    expect(Math.abs(x) % LAND.stripWidth).toBe(LAND.stripWidth / 2);
    expect(posts).toContainEqual([-x, 0, -z]);
  }
});
