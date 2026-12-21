import type { MatchSession, lobbyRules } from '@contracts';

type Lobby = lobbyRules.Lobby;
type Mode = lobbyRules.Mode;
type Access = lobbyRules.Access;

export interface Person {
  id: string;
  name: string;
  state: 'online' | 'away' | 'offline';
  friend: 'yes' | 'no' | 'sent' | 'asks';
  /** What they are doing. 'here' is this lobby. */
  where: 'here' | 'lobby' | 'match' | 'idle';
  /** How long their match has run. */
  minutes?: number;
  /** How the local player met them, for people from recent matches. */
  met?: string;
  invited: boolean;
}

export interface ChatLine {
  id: string;
  name: string;
  text: string;
}

export interface PlatformListener {
  /** The lobby, the chat or a person changed. */
  changed(): void;
  notice(text: string): void;
  invited(from: Person, mode: Mode): void;
  /** Every player in the lobby gets this at the same time. */
  matchStarting(session: MatchSession): void;
}

/**
 * Friends, invites and the lobby everyone shares. The screen knows nothing
 * else about the network, so going online means writing one more of these.
 */
export interface Platform {
  readonly me: { id: string; name: string };
  /** What somebody else enters to add this player as a friend. */
  readonly friendCode: string;
  readonly lobby: Lobby;
  readonly chat: readonly ChatLine[];
  listen(listener: PlatformListener): void;

  friends(): Person[];
  requests(): Person[];
  recent(): Person[];

  rename(name: string): void;
  leaveLobby(): void;
  joinFriend(id: string): void;
  /** Returns why it failed, or null. */
  joinCode(text: string): string | null;
  invite(id: string, seat?: number): void;
  removePlayer(id: string): void;
  move(seat: number): void;
  setMode(mode: Mode): void;
  setAccess(access: Access): void;
  setReady(ready: boolean): void;
  startMatch(): void;
  sendChat(text: string): void;

  /** Sends a request, or accepts theirs. */
  addFriend(id: string): void;
  ignoreRequest(id: string): void;
  findByFriendCode(text: string): { person: Person } | { error: string };
}
