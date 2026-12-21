import { blastDelay, plotPosition } from '@contracts';
import type { BuildingState, MatchEvent } from '@contracts';

/** Buildings that the rules have already removed, but that stand until the wave of a core's blast reaches them. */
export class FallingBuildings {
  private waiting: { building: Readonly<BuildingState>; until: number }[] = [];

  clear(): void {
    this.waiting = [];
  }

  /** The buildings still to draw. One gives way at once if something new stands on its plot. */
  update(events: readonly MatchEvent[], buildings: readonly BuildingState[], time: number): Readonly<BuildingState>[] {
    for (const event of events) {
      if (event.type !== 'building-destroyed') continue;
      const { x, z } = plotPosition(event.building.plot);
      const delay = blastDelay(events, event.building.side, x, z);
      if (delay > 0) this.waiting.push({ building: event.building, until: time + delay });
    }
    this.waiting = this.waiting.filter(({ building, until }) => time < until && !buildings.some(({ plot }) => plot === building.plot));
    return this.waiting.map(({ building }) => building);
  }
}
