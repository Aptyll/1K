import { FIELD } from '@contracts';
import type { DrawItem, GameModule } from '@contracts';
import { DRESSING } from './dressing';

/** The placeholder ground of the battlefield module still lies at 0, so the road sits just above it. */
const LIFT = 0.05;
const ROAD_TILE = 4;
const YARD_TILE = 12;
const STRETCH = 24;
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
  for (let x = YARD_TILE / 2; x < FIELD.halfLength; x += YARD_TILE) {
    items.push({ visual: 'nature-yard', position: [x, LIFT, -YARD_Z] }, { visual: 'nature-yard', position: [x, LIFT, YARD_Z] });
  }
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
