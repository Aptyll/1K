import type { Action, Lobby } from './lobby';
import type { Command, Difficulty, MatchSetup } from './match';

/**
 * What the game and its server say to each other, as JSON over a WebSocket at
 * `/room/<code>`, or `/room/new` for a new lobby. Raise the version when an old
 * page could misunderstand a new server.
 */
export const ONLINE_VERSION = 1;

export type LobbyAction = Action | { type: 'start' };

/** A command and the tick it happens on. */
export type LoggedCommand = readonly [tick: number, command: Command];

export type ClientMessage =
  /**
   * Always first. The secret proves that a returning player is the same one, and is never passed on.
   * The difficulty is for the computer players of a lobby they open.
   */
  | { type: 'hello'; version: number; id: string; secret: string; name: string; difficulty: Difficulty }
  | { type: 'lobby'; action: LobbyAction }
  | { type: 'chat'; text: string }
  | { type: 'command'; command: Command }
  /** A fingerprint of the match after a tick, to notice machines that disagree. */
  | { type: 'checksum'; tick: number; value: number }
  /** The player left the match for good, or saw it end. They stay in the lobby. */
  | { type: 'match-left' }
  /** The player left the lobby. */
  | { type: 'goodbye' };

export type ServerMessage =
  | { type: 'lobby'; lobby: Lobby }
  | { type: 'chat'; id: string; name: string; text: string }
  /** Something the player asked for did not work. */
  | { type: 'notice'; text: string }
  /** The player is not in the lobby, or not any more. The connection closes. */
  | { type: 'closed'; reason: string }
  /** A match to play. `log` has everything so far, for a player who comes back. */
  | { type: 'match'; setup: MatchSetup; closedTicks: number; log: readonly LoggedCommand[] }
  /** Every tick below `closedTicks` is final. `commands` are the ones added since the last message. */
  | { type: 'ticks'; closedTicks: number; commands: readonly LoggedCommand[] }
  /** The match is over for everyone, or gone. The players stay in the lobby. */
  | { type: 'match-closed'; reason: string }
  /** Two machines disagree about the match, which is a bug in the game. */
  | { type: 'out-of-sync'; tick: number };
