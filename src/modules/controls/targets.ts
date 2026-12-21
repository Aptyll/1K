import { FIELD, plotPosition, sideSign } from '@contracts';
import type { MatchState, Side, UnitView, VisualDef } from '@contracts';
import type { Target } from './picking';

type Size = Pick<Target, 'radius' | 'height'>;
/** Used for models, whose size is not known here yet. */
const TYPICAL: Record<Target['kind'], Size> = { unit: { radius: 0.9, height: 2 }, building: { radius: 2.4, height: 3.5 } };

function sizeOf(visual: VisualDef | undefined, kind: Target['kind']): Size {
  if (!visual || !('parts' in visual) || !visual.parts.length) return TYPICAL[kind];
  const reach = visual.parts.map(({ at, size }) => Math.max(Math.abs(at[0]) + size[0] / 2, Math.abs(at[2]) + size[2] / 2));
  const tops = visual.parts.map(({ at, size }) => at[1] + size[1] / 2);
  return { radius: Math.max(...reach), height: Math.max(...tops) };
}

/** Everything on the field that can be clicked, by id. */
export class Targets {
  readonly byId = new Map<number, Target>();
  private sizes = new Map<string, Size>();

  constructor(private readonly visuals: ReadonlyMap<string, VisualDef>) {}

  private size(type: string, kind: Target['kind']): Size {
    let size = this.sizes.get(type);
    if (!size) this.sizes.set(type, (size = sizeOf(this.visuals.get(type), kind)));
    return size;
  }

  update(match: Readonly<MatchState>, units: readonly UnitView[], player: { id: string; side: Side } | undefined): void {
    this.byId.clear();
    for (const { state, x, z } of units) {
      const friendly = state.side === player?.side;
      this.byId.set(state.id, {
        id: state.id, type: state.type, kind: 'unit', own: state.ownerId === player?.id, friendly, x, z, health: state.hp / state.maxHp,
        ...this.size(state.type, 'unit'),
      });
    }
    for (const { id, type, side, plot, ownerId, hp, maxHp } of match.buildings) {
      this.byId.set(id, {
        id, type, kind: 'building', own: ownerId === player?.id, friendly: side === player?.side, health: hp / maxHp,
        ...plotPosition(plot),
        ...this.size(type, 'building'),
      });
    }
  }
}

export const basePosition = (side: Side): { x: number; z: number } => ({ x: sideSign(side) * FIELD.baseX, z: 0 });
/** How close to a base's middle a click still means the base. */
export const BASE_RADIUS = 5;
