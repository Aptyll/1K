import type { BuildingState, MatchState, UnitOrder, UnitState } from '@contracts';

/** Queued orders beyond this many are dropped. */
export const MAX_QUEUED = 16;

/** The living unit or building with this id. Nothing can harm a shielded building, so it is no target. */
export const findTarget = (state: MatchState, id: number): UnitState | BuildingState | undefined =>
  state.units.find((unit) => unit.id === id && unit.hp > 0) ?? state.buildings.find((b) => b.id === id && b.hp > 0 && !b.shielded);

function begin(unit: UnitState, { order, goal, targetId }: UnitOrder): void {
  unit.order = order;
  // Hold and stop mean the place where the unit is when their turn comes.
  unit.goal = order === 'hold' || order === 'guard' ? { x: unit.x, z: unit.z } : goal && { ...goal };
  if (targetId === undefined) delete unit.targetId;
  else unit.targetId = targetId;
}

/** Orders that never finish by themselves give way as soon as another is queued. */
const isEndless = ({ order, goal }: UnitState): boolean => order === 'hold' || order === 'guard' || (order === 'march' && goal === null);

export function giveOrder(unit: UnitState, order: UnitOrder, queued: boolean): void {
  if (!queued) {
    delete unit.queue;
    begin(unit, order);
    return;
  }
  unit.queue ??= [];
  if (unit.queue.length < MAX_QUEUED) unit.queue.push(order);
  if (isEndless(unit)) nextOrder(unit);
}

/** Call when the current order is done. A unit with nothing queued guards where it is. */
export function nextOrder(unit: UnitState): void {
  begin(unit, unit.queue?.shift() ?? { order: 'guard', goal: null });
  if (!unit.queue?.length) delete unit.queue;
  else if (isEndless(unit)) nextOrder(unit);
}
