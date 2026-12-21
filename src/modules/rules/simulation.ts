import { FIELD, LAND, TICKS_PER_SECOND, plotPosition } from '@contracts';
import type {
  BaseState, BuildingState, Command, MatchEvent, MatchSetup, MatchState, PlayerState, Side, Simulation, UnitState,
} from '@contracts';
import { createBot } from './bot';
import type { Bot } from './bot';
import { buildingType, createBuildOptions, unitType } from './catalog';
import { checksumOf } from './checksum';
import { Combat, capturingSide, corePosition } from './combat';
import type { Fighter } from './combat';
import { SIDES, depthOf, enemyOf, forwardOf, incomeOf, isHome, landHeld, linkedNeighbours, previewPlot } from './land';
import { findTarget, giveOrder } from './orders';
import { createRandom } from './random';
import { TUNING } from './tuning';
import type { BotStyle } from './tuning';

const toTicks = (seconds: number): number => Math.round(seconds * TICKS_PER_SECOND);
const isPoint = (x: unknown, z: unknown): boolean => Number.isFinite(x) && Number.isFinite(z);

/** Armies walk in from the far side, so more than half aim for the near half of the lane. That fills its whole width. */
const pickLaneZ = (roll: number) => (1 - 2 * roll * Math.sqrt(roll)) * (FIELD.laneHalfWidth - 1);

/** `botStyles` replaces a bot's difficulty by player id, for balance tests. */
export function createSimulation(setup: MatchSetup, botStyles: Record<string, BotStyle> = {}): Simulation {
  const random = createRandom(setup.seed);
  const beatTicks = toTicks(TUNING.beatSeconds);
  const base = (): BaseState => ({ hp: TUNING.core.shieldHp, maxHp: TUNING.core.shieldHp, shields: TUNING.core.shields, safeUntilTick: 0 });
  const state: MatchState = {
    tick: 0,
    winner: null,
    beat: { everyTicks: beatTicks, nextTick: beatTicks },
    endsAtTick: toTicks(TUNING.timeLimitSeconds),
    land: { border: LAND.strips / 2, capture: 0 },
    cornered: { robots: 1, nature: 1 },
    bases: { robots: base(), nature: base() },
    players: setup.players.map(({ id, side }) => ({ id, side, gold: TUNING.startGold, income: 0, surrendered: false })),
    units: [],
    buildings: [],
  };
  const buildOptions = createBuildOptions();
  const bots = new Map<string, Bot>();
  function setControl(playerId: string, control: unknown): void {
    if (control === 'human') bots.delete(playerId);
    else if (control === 'bot' && !bots.has(playerId)) {
      const seat = setup.players.findIndex(({ id }) => id === playerId);
      const player = setup.players[seat]!;
      const style = botStyles[playerId] ?? (player.difficulty ? TUNING.bots[player.difficulty] : TUNING.standIn);
      bots.set(playerId, createBot(player, style, createRandom(setup.seed * 31 + seat)));
    }
  }
  for (const { id, control } of setup.players) setControl(id, control);
  let fighters: Fighter[] = [];
  let events: MatchEvent[] = [];
  let nextId = 1;
  /** Ticks each side has spent taking the next strip. */
  let captureTicks = 0;
  const age = new Map<number, number>();
  const emit = (event: MatchEvent) => void events.push(event);
  const combat = new Combat(state, emit);

  // ---------------------------------------------------------------- buildings

  /** Links, growth and income follow from the buildings, so work them out again after any change. */
  function refresh(): void {
    for (const b of state.buildings) {
      b.links = linkedNeighbours(state, b.plot, b.side, b.role).map(({ id }) => id);
      const beats = age.get(b.id) ?? 0;
      b.growth = b.side === 'robots' || beats < TUNING.growthBeats[0]! ? 0 : beats < TUNING.growthBeats[1]! ? 1 : 2;
      b.upgradeCost = b.level < TUNING.maxLevel ? TUNING.cost[b.role] : null;
      b.sellValue = Math.floor(invested(b) * TUNING.sellRefund);
      b.strength = 1 + b.links.length * TUNING.linkBonus + b.growth * TUNING.growthBonus;
    }
    for (const side of SIDES) {
      state.cornered[side] = 1 + Math.max(0, LAND.strips / 2 - landHeld(state, side)) * TUNING.corneredPerStrip;
    }
    for (const player of state.players) player.income = incomeOf(state, player);
  }

  const invested = (b: BuildingState): number => TUNING.cost[b.role] * b.level;

  function removeBuildings(gone: (b: BuildingState) => boolean, refund: number, event: 'building-sold' | 'building-destroyed'): void {
    const removed = state.buildings.filter(gone);
    if (removed.length === 0) return;
    for (const building of removed) {
      state.players.find(({ id }) => id === building.ownerId)!.gold += Math.floor(invested(building) * refund);
      age.delete(building.id);
      emit({ type: event, building });
    }
    state.buildings = state.buildings.filter((b) => !removed.includes(b));
    refresh();
  }

  function build(player: PlayerState, type: string, plot: number): void {
    const option = buildOptions.find((o) => o.building === type && o.side === player.side);
    if (!option || previewPlot(state, player, option.role, plot).problem) return;
    player.gold -= option.cost;
    const hp = TUNING.buildingHp[option.role];
    const building: BuildingState = {
      id: nextId++, type: buildingType(player.side, option.role), role: option.role, side: player.side, ownerId: player.id, plot,
      shielded: isHome(plot, player.side),
      hp, maxHp: hp, level: 1, rally: null, links: [], growth: 0, strength: 1, upgradeCost: null, sellValue: 0,
    };
    state.buildings.push(building);
    emit({ type: 'building-placed', building });
    refresh();
  }

  function upgrade(player: PlayerState, building: BuildingState, elite: boolean): void {
    const cost = TUNING.cost[building.role];
    if (building.level >= TUNING.maxLevel || player.gold < cost) return;
    player.gold -= cost;
    building.level = (building.level + 1) as BuildingState['level'];
    if (elite && building.level === TUNING.maxLevel && building.role !== 'harvester') building.elite = true;
    const more = TUNING.buildingHp[building.role] * TUNING.levelHealth;
    building.maxHp += more;
    building.hp += more;
    emit({ type: 'building-upgraded', building });
    refresh();
  }

  // ---------------------------------------------------------------- commands

  const ownBuildings = (player: PlayerState, ids: readonly number[]) =>
    state.buildings.filter((b) => b.ownerId === player.id && ids.includes(b.id));

  /** Commands come from other machines, so nothing in them is trusted. */
  function apply(command: Command): void {
    const player = state.players.find(({ id }) => id === command.playerId);
    if (!player || player.surrendered) return;
    if (command.type === 'build') build(player, command.building, command.plot);
    else if (command.type === 'surrender') player.surrendered = true;
    else if (command.type === 'set-control') setControl(player.id, command.control);
    else if (command.type === 'order') order(player, command);
    else if (command.type === 'rally') {
      if (!Array.isArray(command.buildingIds)) return;
      const { point } = command;
      if (point && !isPoint(point.x, point.z)) return;
      for (const b of ownBuildings(player, command.buildingIds)) if (b.role !== 'harvester') b.rally = point && onField(point.x, point.z);
    } else {
      const [building] = ownBuildings(player, [command.buildingId]);
      if (!building) return;
      if (command.type === 'upgrade') upgrade(player, building, command.elite === true);
      else if (command.type === 'sell') removeBuildings((b) => b === building, TUNING.sellRefund, 'building-sold');
    }
  }

  const onField = (x: number, z: number) => ({
    x: Math.min(FIELD.baseX, Math.max(-FIELD.baseX, x)),
    z: Math.min(FIELD.laneHalfWidth, Math.max(-FIELD.laneHalfWidth, z)),
  });

  function order(player: PlayerState, command: Extract<Command, { type: 'order' }>): void {
    if (!Array.isArray(command.unitIds)) return;
    const ids = new Set(command.unitIds);
    const units = state.units.filter((unit) => unit.ownerId === player.id && ids.has(unit.id));
    const { x, z } = command;
    const queued = command.queued === true;
    const target = command.order === 'attack' && Number.isInteger(command.targetId) ? findTarget(state, command.targetId!) : undefined;
    if (command.order === 'hold' || command.order === 'stop') {
      for (const unit of units) giveOrder(unit, { order: command.order === 'hold' ? 'hold' : 'guard', goal: null }, queued);
    } else if (target && target.side !== player.side) {
      for (const unit of units) giveOrder(unit, { order: 'focus', goal: null, targetId: target.id }, queued);
    } else if (command.order === 'attack' && x === undefined && z === undefined) {
      for (const unit of units) giveOrder(unit, { order: 'march', goal: null }, queued);
    } else if ((command.order === 'attack' || command.order === 'move') && isPoint(x, z)) {
      // Spread a group over a block, so that it does not fight for one spot.
      const across = Math.min(8, Math.ceil(Math.sqrt(units.length)));
      const back = forwardOf(player.side) * -1.4;
      const rows = Math.ceil(units.length / across);
      units.forEach((unit, i) => {
        const row = Math.floor(i / across);
        const goal = onField(x! + (row - (rows - 1) / 2) * back, z! + ((i % across) - (across - 1) / 2) * 1.4);
        giveOrder(unit, { order: command.order === 'move' ? 'move' : 'march', goal }, queued);
      });
    }
  }

  // ---------------------------------------------------------------- the beat

  function spawn(building: BuildingState, alive: Record<Side, number>): void {
    const { side } = building;
    if (building.role === 'harvester') return;
    const stats = TUNING.units[side][building.role];
    if (age.get(building.id)! % stats.every !== 0) return;
    const at = plotPosition(building.plot);
    const { elite } = building;
    const power = building.strength * (elite ? TUNING.elitePower : 1);
    const count = Math.min(stats.count * (elite ? building.level - 1 : building.level), TUNING.maxUnitsPerSide - alive[side]);
    for (let i = 0; i < count; i++) {
      alive[side]++;
      const hp = stats.hp * power;
      const unit: UnitState = {
        id: nextId++, type: unitType(side, building.role), role: building.role, side, ownerId: building.ownerId,
        x: at.x + forwardOf(side) * 1.5 + (random() - 0.5) * 3,
        z: Math.sign(at.z) * (FIELD.laneHalfWidth + random()),
        dirX: forwardOf(side), dirZ: 0, hp, maxHp: hp, ...(elite && { elite }), action: 'move',
        order: 'march', goal: building.rally && { ...building.rally },
      };
      fighters.push({
        unit, stats, power, laneZ: pickLaneZ(random()),
        wait: random() * 0.3, lastFight: -1000, lastInRange: -1000, inLane: false, target: null,
      });
      state.units.push(unit);
      emit({ type: 'unit-spawned', unit, buildingId: building.id });
    }
  }

  function beat(): void {
    emit({ type: 'beat' });
    state.beat.nextTick = state.tick + beatTicks;
    for (const player of state.players) player.gold += player.income;
    const alive = { robots: 0, nature: 0 };
    for (const unit of state.units) alive[unit.side]++;
    for (const building of state.buildings) {
      age.set(building.id, (age.get(building.id) ?? 0) + 1);
      spawn(building, alive);
    }
    refresh();
  }

  // ---------------------------------------------------------------- cores and land

  function breakShields(): void {
    for (const side of SIDES) {
      const own = state.bases[side];
      if (own.hp > 0 || own.shields === 0) continue;
      own.shields--;
      own.hp = own.shields > 0 ? own.maxHp : 0;
      own.safeUntilTick = state.tick + toTicks(TUNING.core.safeSeconds);
      const blastRadius = TUNING.core.blastStrips * LAND.stripWidth;
      const gold = own.shields > 0 ? TUNING.core.rebuildGold : 0;
      emit({ type: 'shield-broken', side, shieldsLeft: own.shields, blastRadius, gold });
      if (own.shields === 0) continue;
      for (const player of state.players) if (player.side === side) player.gold += gold;
      const core = corePosition(side);
      for (const unit of state.units) if (unit.side !== side && Math.abs(unit.x - core.x) < blastRadius) unit.hp = 0;
      const cleared = (b: BuildingState) => b.side !== side && depthOf(b.plot, side) < TUNING.core.blastStrips;
      removeBuildings(cleared, TUNING.destroyedRefund, 'building-destroyed');
      while (landHeld(state, side) < TUNING.core.blastStrips) takeStrip(side);
    }
  }

  function takeStrip(side: Side): void {
    const strip = side === 'robots' ? state.land.border : state.land.border - 1;
    state.land.border += forwardOf(side);
    emit({ type: 'strip-taken', strip, side });
    refresh();
  }

  function moveBorder(): void {
    const side = capturingSide(state);
    const forward = side ? forwardOf(side) : 0;
    captureTicks = side && captureTicks * forward >= 0 ? captureTicks + forward : forward;
    if (side && Math.abs(captureTicks) >= toTicks(TUNING.captureSeconds)) {
      captureTicks = 0;
      takeStrip(side);
    }
    state.land.capture = captureTicks / toTicks(TUNING.captureSeconds);
  }

  function removeDead(): void {
    if (state.units.some((unit) => unit.hp <= 0)) {
      for (const unit of state.units) if (unit.hp <= 0) emit({ type: 'unit-died', unit });
      fighters = fighters.filter(({ unit }) => unit.hp > 0);
      state.units = fighters.map(({ unit }) => unit);
    }
    removeBuildings((b) => b.hp <= 0, TUNING.destroyedRefund, 'building-destroyed');
  }

  function checkEnd(): void {
    const lost = (side: Side) => state.bases[side].shields === 0;
    const gaveUp = (side: Side) => {
      // Computer teammates never give up, so only the people decide.
      const people = state.players.filter((player) => player.side === side && !bots.has(player.id));
      return people.length > 0 && people.every((player) => player.surrendered);
    };
    const end = (side: Side | 'draw', reason: 'core' | 'time' | 'surrender') => {
      state.winner = side;
      emit({ type: 'match-won', side, reason });
    };
    const loser = SIDES.filter(lost);
    const quitter = SIDES.filter(gaveUp);
    if (loser.length > 0) end(loser.length === 2 ? 'draw' : enemyOf(loser[0]!), 'core');
    else if (quitter.length > 0) end(quitter.length === 2 ? 'draw' : enemyOf(quitter[0]!), 'surrender');
    else if (state.tick >= state.endsAtTick) {
      const { robots, nature } = state.bases;
      const lead = robots.shields - nature.shields || landHeld(state, 'robots') - landHeld(state, 'nature');
      end(lead > 0 ? 'robots' : lead < 0 ? 'nature' : 'draw', 'time');
    }
  }

  refresh();
  return {
    state,
    buildOptions,
    checksum: () => checksumOf(state),
    previewBuild(playerId, type, plot) {
      const player = state.players.find(({ id }) => id === playerId);
      const option = buildOptions.find((o) => o.building === type && o.side === player?.side);
      if (!player || !option) return { problem: 'Not available', fits: false, linksTo: [], shielded: false, strength: 1, pay: 0 };
      return previewPlot(state, player, option.role, plot);
    },
    step(commands) {
      events = [];
      if (state.winner) return events;
      for (const command of commands) apply(command);
      for (const bot of bots.values()) for (const command of bot.think(state)) apply(command);
      state.tick++;
      if (state.tick >= state.beat.nextTick) beat();
      combat.step(fighters);
      breakShields();
      removeDead();
      moveBorder();
      checkEnd();
      return events;
    },
  };
}
