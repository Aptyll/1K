import type { Controls } from './controls';
import type { Command, Difficulty, MatchEvent, MatchSession, MatchState, Simulation, UnitState } from './match';
import type { Audio, Scene, ServiceFactories } from './services';
import type { SettingsStore } from './settings';
import type { VisualDef } from './visuals';

/** A unit between two ticks, so that movement looks smooth at any frame rate. */
export interface UnitView {
  state: Readonly<UnitState>;
  x: number;
  z: number;
}

export interface Frame {
  /** Seconds since the app started, and since the last frame. Both stand still while the match is paused. */
  time: number;
  dt: number;
  match: Readonly<MatchState>;
  units: readonly UnitView[];
  /** What happened since the last frame, oldest first. */
  events: readonly MatchEvent[];
}

/** What a running module can reach. */
export interface Game {
  readonly scene: Scene;
  readonly visuals: ReadonlyMap<string, VisualDef>;
  readonly settings: SettingsStore;
  readonly controls: Controls;
  readonly audio: Audio;
  /** The current match. Read these when needed, because a new match replaces them. */
  readonly session: MatchSession;
  readonly simulation: Simulation;
  /** Sends a command for the local player. */
  send(command: Command): void;
  /** Replaces the current match. */
  startMatch(session: MatchSession): void;
  /**
   * Stops the match until the returned function is called or another match starts.
   * Returns null and does nothing unless exactly one person plays, on this machine.
   */
  pause(): (() => void) | null;
  /** Takes the local player out of the match, without asking. */
  leaveMatch(): void;
  /** Starts another match with the same players, and if wanted with computer players of another difficulty. */
  playAgain(difficulty?: Difficulty): void;
  /** A full-screen HTML layer of the module's own. */
  overlay(moduleId: string): HTMLElement;
}

export interface ModuleInstance {
  /** Called when a match replaces the current one. */
  matchStarted?(): void;
  /**
   * Called when the player leaves the match. Return true to decide what comes
   * next, as a lobby does. Otherwise a new local match starts.
   */
  matchLeft?(): boolean;
  /**
   * Called when the player asks for another match. Return true to start it, as an
   * online match must. Otherwise the same players start again on this machine.
   */
  playAgain?(difficulty?: Difficulty): boolean;
  /** Called once per rendered frame, in no particular order between modules. */
  frame?(frame: Frame): void;
}

/** The default export of `src/modules/<id>/index.ts`, found automatically. */
export interface GameModule {
  /** Same as the folder name. */
  id: string;
  /** Services this module supplies. */
  services?: Partial<ServiceFactories>;
  /** Called once, after every service exists and every visual is loaded. */
  start?(game: Game): ModuleInstance | void;
}
