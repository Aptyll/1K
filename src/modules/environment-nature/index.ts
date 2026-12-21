import { FIELD } from '@contracts';
import type { DrawItem, GameModule } from '@contracts';
import { DRESSING, EDGE } from './dressing';

/** The placeholder ground of the battlefield module still lies at 0, so the road sits just above it. */
const LIFT = 0.05;
const ROAD_TILE = 4;
const YARD_TILE = 12;
const STRETCH = 24;
/** Beside the first metres of road the valley floor is open: it ends here in a cliff above the gorge. */
const GORGE = 7;
const CURB_Z = FIELD.laneHalfWidth + 0.5;
const YARD_Z = FIELD.halfWidth - YARD_TILE / 2;

function natureSide(): DrawItem[] {
  const items: DrawItem[] = [{ visual: 'nature-roots', position: [0, LIFT, 0] }];
  for (let i = 0; i < FIELD.halfLength / ROAD_TILE; i++) {
    const x = (i + 0.5) * ROAD_TILE;
    items.push(
      { visual: `nature-road-${'abc'[i % 3]}`, position: [x, LIFT, 0] },
      { visual: 'nature-curb', position: [x, LIFT, -CURB_Z] },
      { visual: 'nature-curb', position: [x, LIFT, CURB_Z], heading: Math.PI },
    );
  }
  for (const z of [-YARD_Z, YARD_Z]) items.push({ visual: 'nature-bank', position: [GORGE, LIFT, z] });
  for (let x = GORGE + YARD_TILE / 2; x - YARD_TILE / 2 < FIELD.halfLength; x += YARD_TILE) {
    items.push({ visual: 'nature-yard', position: [x, LIFT, -YARD_Z] }, { visual: 'nature-yard', position: [x, LIFT, YARD_Z] });
  }
  for (const [visual, x, z, heading, scale] of EDGE) items.push({ visual, position: [x, LIFT, z], heading, scale });
  for (let start = 0; start < FIELD.halfLength; start += STRETCH) {
    for (const [visual, x, z, heading, scale] of DRESSING) {
      if (start + x < FIELD.halfLength) items.push({ visual, position: [start + x, LIFT, z], heading, scale });
    }
  }
  return items;
}

export default {
  id: 'environment-nature',
  start({ scene }) {
    scene.addStatic(natureSide());
  },
} satisfies GameModule;
