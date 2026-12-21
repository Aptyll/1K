import { buildingPose } from '@contracts';
import type { BuildingState, MatchEvent, Vec3 } from '@contracts';
import { HEARTLIGHT } from './shield-glow';

const GROW_SECONDS = 0.5;
const FLASH_SECONDS = 0.9;
/** How much brighter than its heart's light a building starts. */
const FLASH = 1.7;

/** From 0 to 1, a little too far, and back. */
function pop(t: number): number {
  const back = Math.min(t, 1) - 1;
  return 1 + 3.2 * back ** 3 + 2.2 * back ** 2;
}

/** The moment when a building goes up or gains a level: it springs to its new size in a flash of its heart's light. */
export class RisingBuildings {
  private started = new Map<number, { time: number; from: number }>();

  clear(): void {
    this.started.clear();
  }

  update(events: readonly MatchEvent[], time: number): void {
    for (const [id, { time: start }] of this.started) if (time - start >= FLASH_SECONDS) this.started.delete(id);
    for (const event of events) {
      if (event.type !== 'building-placed' && event.type !== 'building-upgraded') continue;
      const { id, level } = event.building;
      const before = level === 3 ? 2 : 1;
      this.started.set(id, { time, from: event.type === 'building-placed' ? 0 : buildingPose({ ...event.building, level: before }).scale });
    }
  }

  /** How to change the drawing of a building right now, or null for one that is at rest. `part` is the scale of its newest part. */
  moment(building: Readonly<BuildingState>, time: number): { scale: number; part: number; tint: Vec3 } | null {
    const start = this.started.get(building.id);
    if (!start) return null;
    const { scale: to } = buildingPose(building);
    const grown = pop((time - start.time) / GROW_SECONDS);
    const flash = Math.max(0, 1 - (time - start.time) / FLASH_SECONDS) ** 2;
    const [r, g, b] = HEARTLIGHT[building.side];
    const lit = (channel: number): number => 1 + (channel * FLASH - 1) * flash;
    return { scale: start.from + (to - start.from) * grown, part: to * grown, tint: [lit(r), lit(g), lit(b)] };
  }
}
