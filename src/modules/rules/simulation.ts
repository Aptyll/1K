import { BUILD_SLOTS_PER_SIDE, FIELD, TICKS_PER_SECOND, buildSlotPosition, sideSign } from '@contracts';
import type { Command, MatchEvent, MatchSetup, MatchState, PlayerState, Side, Simulation, UnitState } from '@contracts';
import { BUILDINGS, UNITS } from './stats';

/** Placeholder rules: enough of a tug of war for the other modules to work against. */
const START_GOLD = 200;
const GOLD_PER_SECOND = 10;
const BASE_HP = 1000;
const BASE_RADIUS = 4;
/** How far a unit notices enemies, in metres. */
const SIGHT = 12;

const enemyOf = (side: Side): Side => (side === 'robots' ? 'nature' : 'robots');
const toTicks = (seconds: number): number => Math.max(1, Math.round(seconds * TICKS_PER_SECOND));

/** Seeded random numbers (mulberry32), the same on every machine. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSimulation(setup: MatchSetup): Simulation {
  const random = createRandom(setup.seed);
  const state: MatchState = {
    tick: 0,
    winner: null,
    bases: { robots: { hp: BASE_HP, maxHp: BASE_HP }, nature: { hp: BASE_HP, maxHp: BASE_HP } },
    players: setup.players.map(({ id, side }) => ({ id, side, gold: START_GOLD })),
    units: [],
    buildings: [],
  };
  const bots = new Set(setup.players.filter((player) => player.control === 'bot').map((player) => player.id));
  /** Tick on which each unit may attack again, and each building spawns next. */
  const readyAt = new Map<number, number>();
  let nextId = 1;
  let events: MatchEvent[] = [];

  const slotIsFree = (side: Side, slot: number) =>
    !state.buildings.some((building) => building.side === side && building.slot === slot);

  function build(player: PlayerState, type: string, slot: number): void {
    const stats = BUILDINGS.get(type);
    if (!stats || stats.side !== player.side || player.gold < stats.cost) return;
    if (!Number.isInteger(slot) || slot < 0 || slot >= BUILD_SLOTS_PER_SIDE || !slotIsFree(player.side, slot)) return;
    player.gold -= stats.cost;
    const building = { id: nextId++, type, side: player.side, ownerId: player.id, slot };
    state.buildings.push(building);
    readyAt.set(building.id, state.tick + toTicks(stats.spawnEvery));
    events.push({ type: 'building-placed', building });
  }

  function apply(command: Command): void {
    const player = state.players.find(({ id }) => id === command.playerId);
    if (player && command.type === 'build') build(player, command.building, command.slot);
    if (player && command.type === 'surrender') win(enemyOf(player.side));
  }

  function win(side: Side): void {
    if (state.winner) return;
    state.winner = side;
    events.push({ type: 'match-won', side });
  }

  function runBot(player: PlayerState): void {
    const choices = [...BUILDINGS.values()].filter((b) => b.side === player.side && b.cost <= player.gold);
    const choice = choices[Math.floor(random() * choices.length)];
    if (!choice) return;
    for (let slot = 0; slot < BUILD_SLOTS_PER_SIDE; slot++) {
      if (slotIsFree(player.side, slot)) return build(player, choice.id, slot);
    }
  }

  function spawnUnits(): void {
    for (const building of state.buildings) {
      if (state.tick < readyAt.get(building.id)!) continue;
      const { spawns, spawnEvery } = BUILDINGS.get(building.type)!;
      const { hp } = UNITS.get(spawns)!;
      readyAt.set(building.id, state.tick + toTicks(spawnEvery));
      const unit: UnitState = {
        id: nextId++,
        type: spawns,
        side: building.side,
        x: buildSlotPosition(building.side, building.slot).x,
        z: (random() * 2 - 1) * (FIELD.laneHalfWidth - 1),
        dirX: -sideSign(building.side),
        dirZ: 0,
        hp,
        maxHp: hp,
        action: 'move',
      };
      state.units.push(unit);
      events.push({ type: 'unit-spawned', unit: { ...unit } });
    }
  }

  function updateUnit(unit: UnitState): void {
    const stats = UNITS.get(unit.type)!;
    let target: UnitState | null = null;
    let distance = SIGHT;
    for (const other of state.units) {
      if (other.side === unit.side || other.hp <= 0) continue;
      const d = Math.sqrt((other.x - unit.x) ** 2 + (other.z - unit.z) ** 2);
      if (d < distance) {
        target = other;
        distance = d;
      }
    }
    const enemy = enemyOf(unit.side);
    const goal = target ?? { x: sideSign(enemy) * (FIELD.baseX - BASE_RADIUS), z: unit.z };
    const dx = goal.x - unit.x;
    const dz = goal.z - unit.z;
    const length = Math.sqrt(dx * dx + dz * dz);
    if (length > 0) {
      unit.dirX = dx / length;
      unit.dirZ = dz / length;
    }

    if (length > stats.range) {
      const step = stats.speed / TICKS_PER_SECOND;
      unit.action = 'move';
      unit.x += unit.dirX * step;
      unit.z += unit.dirZ * step;
      return;
    }
    unit.action = 'attack';
    if (state.tick < (readyAt.get(unit.id) ?? 0)) return;
    readyAt.set(unit.id, state.tick + toTicks(stats.attackEvery));
    events.push({ type: 'unit-attacked', unitId: unit.id, fromX: unit.x, fromZ: unit.z, toX: goal.x, toZ: goal.z });
    if (target) {
      target.hp -= stats.damage;
    } else {
      const base = state.bases[enemy];
      base.hp = Math.max(0, base.hp - stats.damage);
      events.push({ type: 'base-hit', side: enemy, damage: stats.damage });
    }
  }

  function removeDead(): void {
    for (const unit of state.units) {
      if (unit.hp > 0) continue;
      readyAt.delete(unit.id);
      events.push({ type: 'unit-died', unit: { ...unit } });
    }
    state.units = state.units.filter((unit) => unit.hp > 0);
  }

  return {
    state,
    buildOptions: [...BUILDINGS.values()].map(({ id, name, side, cost, spawns }) => ({ building: id, name, side, cost, spawns })),
    step(commands) {
      events = [];
      state.tick++;
      if (state.winner) return events;
      commands.forEach(apply);
      for (const player of state.players) {
        player.gold += GOLD_PER_SECOND / TICKS_PER_SECOND;
        if (bots.has(player.id) && state.tick % TICKS_PER_SECOND === 0) runBot(player);
      }
      spawnUnits();
      for (const unit of state.units) if (unit.hp > 0) updateUnit(unit);
      removeDead();
      for (const side of ['robots', 'nature'] as const) {
        if (state.bases[side].hp <= 0) win(enemyOf(side));
      }
      return events;
    },
  };
}
