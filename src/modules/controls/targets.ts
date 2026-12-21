import { FIELD, plotPosition, sideSign } from '@contracts';
import type { MatchState, Role, Side, UnitView } from '@contracts';
import type { Target } from './picking';

type Size = Pick<Target, 'radius' | 'height'>;
/** From the scale in CONTRIBUTING.md. A unit's weapons may reach past its radius. */
const UNIT_SIZE: Record<Role, Size> = {
  runner: { radius: 0.55, height: 1.35 },
  shooter: { radius: 0.7, height: 2.1 },
  tank: { radius: 1.05, height: 2.7 },
  giant: { radius: 1.6, height: 5.4 },
  harvester: { radius: 0.7, height: 2 },
};
const BUILDING_SIZE: Size = { radius: 2.6, height: 3.5 };

/** Everything on the field that can be clicked, by id. */
export class Targets {
  readonly byId = new Map<number, Target>();

  update(match: Readonly<MatchState>, units: readonly UnitView[], player: { id: string; side: Side } | undefined): void {
    this.byId.clear();
    for (const { state, x, z } of units) {
      const friendly = state.side === player?.side;
      this.byId.set(state.id, {
        id: state.id, type: state.type, kind: 'unit', side: state.side, own: state.ownerId === player?.id, friendly, x, z, health: state.hp / state.maxHp,
        ...UNIT_SIZE[state.role],
      });
    }
    for (const { id, type, side, plot, ownerId, hp, maxHp } of match.buildings) {
      this.byId.set(id, {
        id, type, kind: 'building', side, own: ownerId === player?.id, friendly: side === player?.side, health: hp / maxHp,
        ...plotPosition(plot),
        ...BUILDING_SIZE,
      });
    }
  }
}

export const basePosition = (side: Side): { x: number; z: number } => ({ x: sideSign(side) * FIELD.baseX, z: 0 });
/** How close to a base's middle a click still means the base. */
export const BASE_RADIUS = 5;
