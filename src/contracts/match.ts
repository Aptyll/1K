import type { Side } from './world';

/**
 * Game rules, with no knowledge of visuals, the browser or the network.
 *
 * The same setup and the same commands on the same ticks must always give the
 * same match, so that a match can be networked, replayed and tested.
 */
export const TICKS_PER_SECOND = 20;

export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export interface PlayerSetup {
  id: string;
  name: string;
  side: Side;
  control: 'human' | 'bot';
  /** Bots only. Default 'normal'. */
  difficulty?: Difficulty;
}

export interface MatchSetup {
  seed: number;
  players: readonly PlayerSetup[];
}

export type Role = 'tank' | 'runner' | 'shooter' | 'giant' | 'harvester';

/** Everything a player can do. Plain JSON, because it travels over the network. */
export type Command = { playerId: string } & (
  | { type: 'build'; building: string; plot: number }
  /** The last upgrade of a unit building sends more units, or with `elite` fewer, stronger ones. */
  | { type: 'upgrade'; buildingId: number; elite?: true }
  | { type: 'sell'; buildingId: number }
  /** Without x and z, 'attack' marches on the enemy core. 'hold' and 'stop' need no point. */
  | { type: 'order'; unitIds: readonly number[]; order: 'move' | 'attack' | 'hold' | 'stop'; x?: number; z?: number;
      /** With 'attack': the enemy unit or building to follow and attack. x and z say where it stood. */
      targetId?: number;
      /** Do this after the units' current orders, instead of now. */
      queued?: true;
    }
  /** Where new units gather. null sends them straight at the enemy core. */
  | { type: 'rally'; buildingIds: readonly number[]; point: { x: number; z: number } | null }
  | { type: 'surrender' }
  /** Hands a seat to the computer when its player disconnects, and back when they return. */
  | { type: 'set-control'; control: 'human' | 'bot' }
);

export interface PlayerState {
  id: string;
  side: Side;
  gold: number;
  /** Gold paid on the next beat. */
  income: number;
  surrendered: boolean;
}

export interface UnitState {
  /** Never shared with another unit or building in the match. */
  id: number;
  /** Id of the unit's stats, and of its visual. */
  type: string;
  role: Role;
  side: Side;
  ownerId: string;
  x: number;
  z: number;
  /** Unit vector the unit faces on the ground. */
  dirX: number;
  dirZ: number;
  hp: number;
  maxHp: number;
  /** Stronger than others of its type. */
  elite?: true;
  action: 'idle' | 'move' | 'attack';
  /**
   * march: attack-move to `goal`, or to the enemy core if it is null. guard: stand, but chase what comes near.
   * focus: follow and attack `targetId`, and ignore everything else.
   */
  order: 'march' | 'move' | 'guard' | 'hold' | 'focus';
  goal: { x: number; z: number } | null;
  /** The enemy unit or building of a 'focus' order. */
  targetId?: number;
  /** What it does after this order, in order. */
  queue?: UnitOrder[];
}

export type UnitOrder = Pick<UnitState, 'order' | 'goal' | 'targetId'>;

export interface BuildingState {
  id: number;
  /** Id of the building's stats, and of its visual. */
  type: string;
  role: Role;
  side: Side;
  ownerId: string;
  plot: number;
  /** Stands on the home strips, where the core's shield keeps it from all harm. */
  shielded: boolean;
  hp: number;
  maxHp: number;
  level: 1 | 2 | 3;
  /** At the highest level: it sends fewer, stronger units. */
  elite?: true;
  rally: { x: number; z: number } | null;
  /** Robots: ids of the neighbours it is linked to. */
  links: number[];
  /** Nature: 0 sapling, 1 grown, 2 ancient. */
  growth: 0 | 1 | 2;
  /** Multiplier from links or growth on its units' health and damage, or on a harvester's pay. */
  strength: number;
  /** Price of the next level, or null at the highest. */
  upgradeCost: number | null;
  /** Gold back for selling it. */
  sellValue: number;
}

export interface BaseState {
  /** Health of the shield that is up now. */
  hp: number;
  maxHp: number;
  shields: number;
  /** Takes no damage before this tick. */
  safeUntilTick: number;
}

export interface MatchState {
  tick: number;
  winner: Side | 'draw' | null;
  /** Everyone is paid and every building sends out units on the beat. */
  beat: { everyTicks: number; nextTick: number };
  endsAtTick: number;
  land: {
    /** How many strips robots hold, counted from the left. */
    border: number;
    /** Progress on the next strip, from -1 (nature takes it) to 1 (robots take it). */
    capture: number;
  };
  /** Damage multiplier for a side that has been pushed back. 1 is none. */
  cornered: Record<Side, number>;
  bases: Record<Side, BaseState>;
  players: PlayerState[];
  units: UnitState[];
  buildings: BuildingState[];
}

/** Things that happened during one tick, for visuals and sound. */
export type MatchEvent =
  | { type: 'beat' }
  | { type: 'unit-spawned'; unit: Readonly<UnitState>; buildingId: number }
  | {
      type: 'unit-attacked'; unitId: number; unitType: string;
      /** null for a building or a core. */
      targetId: number | null;
      fromX: number; fromZ: number; toX: number; toZ: number;
      /** Further enemies an arcing shot jumped to, in order. */
      chain: { x: number; z: number }[];
      /** Radius of the burst, 0 for a single target. */
      splash: number;
    }
  | { type: 'unit-died'; unit: Readonly<UnitState> }
  | { type: 'building-placed' | 'building-upgraded' | 'building-sold' | 'building-destroyed'; building: Readonly<BuildingState> }
  /** Unit buildings defend their ground. */
  | { type: 'building-attacked'; building: Readonly<BuildingState>; toX: number; toZ: number }
  | { type: 'building-hit'; building: Readonly<BuildingState>; damage: number }
  | { type: 'base-attacked'; side: Side; toX: number; toZ: number; splash: number }
  | { type: 'base-hit'; side: Side; damage: number }
  /** `gold` is what each defender gets to rebuild. */
  | { type: 'shield-broken'; side: Side; shieldsLeft: number; blastRadius: number; gold?: number }
  | { type: 'strip-taken'; strip: number; side: Side }
  | { type: 'match-won'; side: Side | 'draw'; reason: 'core' | 'time' | 'surrender' };

export interface BuildOption {
  building: string;
  name: string;
  side: Side;
  role: Role;
  /** Price to build it, and again for each upgrade. */
  cost: number;
  /** Id of the unit it spawns, or null for a harvester. */
  spawns: string | null;
  /** Units per spawn at level 1, and beats between spawns. */
  count: number;
  everyBeats: number;
  /** What the elite choice at the last upgrade sends: units per spawn, and their health and damage as a multiplier. null for a harvester. */
  elite: { count: number; power: number } | null;
  /** One line for the player. */
  description: string;
  /** The role it is strong against, and the one that is strong against it. null for a harvester. */
  beats: Role | null;
  losesTo: Role | null;
  maxLevel: number;
}

/** What a building would get on a plot, before it is built. */
export interface PlotPreview {
  /** Why it cannot be built there now, or null. */
  problem: string | null;
  /** The plot suits it. False for a taken plot or the wrong land, but not for a lack of gold. */
  fits: boolean;
  linksTo: number[];
  /** The core's shield would protect it. */
  shielded: boolean;
  /** The strength it would start with, as a multiplier. Its new links also strengthen the neighbours. */
  strength: number;
  /** Harvesters only: gold per beat. */
  pay: number;
}

export interface Simulation {
  /** Read only for everyone except the simulation. */
  readonly state: MatchState;
  readonly buildOptions: readonly BuildOption[];
  previewBuild(playerId: string, building: string, plot: number): PlotPreview;
  /** The same on every machine while a match is in step. */
  checksum(): number;
  /** Advances exactly one tick. Commands that are not allowed are ignored. */
  step(commands: readonly Command[]): MatchEvent[];
}

/**
 * Carries commands between players. A local one is built in; the lobby module
 * can supply a networked one.
 */
export interface CommandChannel {
  send(command: Command): void;
  /**
   * All players' commands for a tick, in an order every player agrees on, or
   * null if they have not all arrived yet. The match waits while it is null.
   */
  poll(tick: number): readonly Command[] | null;
  /**
   * How many ticks from this one on have arrived. If many have, the match catches
   * up, as after rejoining or leaving the tab. Without it, the match never hurries.
   */
  ready?(tick: number): number;
  /** Now and then gets the match's checksum, to compare with the other players. */
  report?(tick: number, checksum: number): void;
  close(): void;
}

export interface MatchSession {
  setup: MatchSetup;
  localPlayerId: string;
  commands: CommandChannel;
}
