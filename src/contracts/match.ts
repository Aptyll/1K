import type { Side } from './world';

/**
 * Game rules, with no knowledge of visuals, the browser or the network.
 *
 * The same setup and the same commands on the same ticks must always give the
 * same match, so that a match can be networked, replayed and tested.
 */
export const TICKS_PER_SECOND = 20;

export interface PlayerSetup {
  id: string;
  name: string;
  side: Side;
  control: 'human' | 'bot';
}

export interface MatchSetup {
  seed: number;
  players: readonly PlayerSetup[];
}

/** Everything a player can do. Plain JSON, because it travels over the network. */
export type Command =
  | { type: 'build'; playerId: string; building: string; slot: number }
  | { type: 'upgrade'; playerId: string; buildingId: number }
  | { type: 'sell'; playerId: string; buildingId: number }
  /** An attack without x and z marches on the enemy base. */
  | { type: 'order'; playerId: string; unitIds: readonly number[]; order: 'move' | 'attack' | 'hold' | 'stop'; x?: number; z?: number }
  /** Where new units gather. Null sends them to the enemy base. */
  | { type: 'rally'; playerId: string; buildingIds: readonly number[]; point: { x: number; z: number } | null }
  | { type: 'surrender'; playerId: string }
  /** Sent only by the server, when a player drops out or comes back. */
  | { type: 'set-control'; playerId: string; control: 'human' | 'bot' };

export interface PlayerState {
  id: string;
  side: Side;
  gold: number;
}

export interface UnitState {
  /** Never shared with another unit or building in the match. */
  id: number;
  /** Id of the unit's stats, and of its visual. */
  type: string;
  side: Side;
  x: number;
  z: number;
  /** Unit vector the unit faces on the ground. */
  dirX: number;
  dirZ: number;
  hp: number;
  maxHp: number;
  action: 'move' | 'attack';
}

export interface BuildingState {
  id: number;
  /** Id of the building's stats, and of its visual. */
  type: string;
  side: Side;
  ownerId: string;
  slot: number;
}

export interface MatchState {
  tick: number;
  winner: Side | null;
  bases: Record<Side, { hp: number; maxHp: number }>;
  players: PlayerState[];
  units: UnitState[];
  buildings: BuildingState[];
}

/** Things that happened during one tick, for visuals and sound. */
export type MatchEvent =
  | { type: 'unit-spawned'; unit: Readonly<UnitState> }
  | { type: 'unit-attacked'; unitId: number; fromX: number; fromZ: number; toX: number; toZ: number }
  | { type: 'unit-died'; unit: Readonly<UnitState> }
  | { type: 'building-placed'; building: Readonly<BuildingState> }
  | { type: 'base-hit'; side: Side; damage: number }
  | { type: 'match-won'; side: Side };

export interface BuildOption {
  building: string;
  name: string;
  side: Side;
  cost: number;
  /** Id of the unit it spawns. */
  spawns: string;
}

export interface Simulation {
  /** Read only for everyone except the simulation. */
  readonly state: MatchState;
  readonly buildOptions: readonly BuildOption[];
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
  close(): void;
}

export interface MatchSession {
  setup: MatchSetup;
  localPlayerId: string;
  commands: CommandChannel;
}
