import type { MatchState, Side, UnitState } from '@contracts';
import { Combat } from './combat';
import type { Fighter } from './combat';
import { SIDES, forwardOf } from './land';
import { TUNING } from './tuning';
import type { UnitRole } from './tuning';

function emptyField(): MatchState {
  return {
    tick: 0, winner: null, land: { border: 7, capture: 0 }, cornered: { robots: 1, nature: 1 }, players: [], buildings: [], units: [],
    bases: { robots: { safeUntilTick: Infinity }, nature: { safeUntilTick: Infinity } },
  } as unknown as MatchState;
}

/** A block of units facing the enemy. `statsSide` lets both armies use the same faction. */
function line(side: Side, statsSide: Side, role: UnitRole, count: number, variant: number): Fighter[] {
  const stats = TUNING.units[statsSide][role];
  return Array.from({ length: count }, (_, i) => {
    const z = ((i % 6) - 2.5) * 1.6 + (variant % 5) * 0.07;
    const unit: UnitState = {
      id: i * 2 + (side === 'robots' ? 1 : 2), type: role, role, side, ownerId: side, x: -forwardOf(side) * (7 + Math.floor(i / 6) * 1.3), z,
      dirX: 1, dirZ: 0, hp: stats.hp, maxHp: stats.hp, action: 'idle', order: 'march', goal: null,
    };
    return { unit, stats, power: 1, laneZ: z, wait: ((i + variant) % 5) * 0.06, lastFight: -1000, lastInRange: -1000, inLane: false, target: null };
  });
}

/** What the same spending on two unit buildings sends out, fighting in the open. Positive: `a` wins, with that share left. */
export function duel(aSide: Side, a: UnitRole, bSide: Side, b: UnitRole, gold: number, variant: number): number {
  const state = emptyField();
  const countOf = (side: Side, role: UnitRole) => {
    const { count, every } = TUNING.units[side][role];
    return Math.max(1, Math.round((count / every / TUNING.cost[role]) * gold));
  };
  let fighters = [...line('robots', aSide, a, countOf(aSide, a), variant), ...line('nature', bSide, b, countOf(bSide, b), variant)];
  const started = { robots: 0, nature: 0 };
  for (const { unit } of fighters) started[unit.side] += unit.maxHp;
  const combat = new Combat(state, () => {});
  const standing = (side: Side) => fighters.reduce((sum, { unit }) => sum + (unit.side === side ? unit.hp : 0), 0) / started[side];
  while (state.tick < 1200 && SIDES.every((side) => standing(side) > 0)) {
    state.tick++;
    combat.step(fighters);
    fighters = fighters.filter(({ unit }) => unit.hp > 0);
  }
  return standing('robots') - standing('nature');
}

/** Milliseconds per tick with this many shooters a side, all in one fight and none of them dying. */
export function measureTick(perSide: number, now: () => number): number {
  const state = emptyField();
  const fighters = [...line('robots', 'robots', 'shooter', perSide, 1), ...line('nature', 'nature', 'shooter', perSide, 1)];
  const combat = new Combat(state, () => {});
  const tick = () => {
    state.tick++;
    combat.step(fighters);
    for (const { unit } of fighters) unit.hp = unit.maxHp;
  };
  for (let i = 0; i < 300; i++) tick();
  const startedAt = now();
  for (let i = 0; i < 300; i++) tick();
  return (now() - startedAt) / 300;
}
