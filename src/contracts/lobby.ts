import type { Difficulty, MatchSetup } from './match';
import type { Side } from './world';

/**
 * Who may sit, move, ready up, start or remove. No screen or network code, so the
 * server and every player's machine use the same file. Each action returns the new lobby, or
 * an error to show the player.
 */
export type Mode = 'team' | 'duel' | 'coop';
export type Access = 'friends' | 'invite' | 'open';

export interface LobbyPlayer {
  id: string;
  name: string;
  ready: boolean;
}

export interface Seat {
  side: Side;
  player: LobbyPlayer | null;
  /** Always played by the computer, so nobody can sit here. */
  computer: boolean;
  /** How well the computer plays while nobody sits here. */
  difficulty: Difficulty;
}

export interface Lobby {
  id: string;
  code: string;
  hostId: string;
  mode: Mode;
  access: Access;
  seats: Seat[];
}

type Who = Pick<LobbyPlayer, 'id' | 'name'>;
export type Failure = { error: string };
export type Result = { lobby: Lobby } | Failure;

/** What a player can ask for, besides starting the match. */
export type Action =
  | { type: 'move'; seat: number }
  | { type: 'ready'; ready: boolean }
  | { type: 'rename'; name: string }
  | { type: 'mode'; mode: Mode }
  | { type: 'access'; access: Access }
  | { type: 'difficulty'; seat: number; difficulty: Difficulty }
  | { type: 'remove'; id: string };

export const MODES: Record<Mode, { label: string; perSide: number; note: string }> = {
  team: { label: '2v2', perSide: 2, note: 'Two against two on one lane' },
  duel: { label: '1v1', perSide: 1, note: 'One against one' },
  coop: { label: 'Co-op', perSide: 2, note: 'You and a friend against the computer' },
};

export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' };

const MAX_NAME = 16;

/** Null if nothing readable is left. */
export function cleanName(text: string): string | null {
  const name = text.replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...name].slice(0, MAX_NAME).join('').trim() || null;
}

export const ACCESS: Record<Access, { label: string; note: string }> = {
  friends: { label: 'Friends can join', note: 'Friends can join from their list.' },
  invite: { label: 'Invite only', note: 'Only people you invite, or who have the code.' },
  open: { label: 'Open to anyone', note: 'Strangers can find this lobby too.' },
};

/** No 0 or O, and no 1 or I, so a code can be read aloud without mistakes. */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

export function makeCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)];
  return code;
}

/** The link that brings somebody straight into a lobby. */
export function inviteLink(page: string, code: string): string {
  const url = new URL(page);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.href;
}

/** Accepts what people really enter: an invite link, lower case, spaces, dashes. */
export function readCode(text: string): string | null {
  const linked = /[?&]room=([^&#\s]+)/.exec(text)?.[1];
  const code = (linked ?? text).toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_CHARS.includes(c)) ? code : null;
}

function emptySeats(mode: Mode, difficulty: (side: Side, place: number) => Difficulty): Seat[] {
  return (['robots', 'nature'] as const).flatMap((side) =>
    Array.from({ length: MODES[mode].perSide }, (_, place) => ({
      side,
      player: null,
      computer: mode === 'coop' && side === 'nature',
      difficulty: difficulty(side, place),
    })),
  );
}

const sit = ({ id, name }: Who): LobbyPlayer => ({ id, name, ready: false });

export function createLobby(options: {
  id: string; code: string; host: Who; mode?: Mode; access?: Access; difficulty?: Difficulty;
}): Lobby {
  const { id, code, host, mode = 'team', access = 'friends', difficulty = 'normal' } = options;
  const seats = emptySeats(mode, () => difficulty);
  seats[0]!.player = sit(host);
  return { id, code, hostId: host.id, mode, access, seats };
}

export const players = (lobby: Lobby): LobbyPlayer[] => lobby.seats.flatMap(({ player }) => player ?? []);
export const seatOf = (lobby: Lobby, id: string): number => lobby.seats.findIndex(({ player }) => player?.id === id);
export const openSeats = (lobby: Lobby): number[] =>
  lobby.seats.flatMap((seat, i) => (seat.player || seat.computer ? [] : i));

/** Takes the wanted seat if it is free. Otherwise sits next to the host if possible. */
export function join(lobby: Lobby, who: Who, wantedSeat = -1): Result {
  if (seatOf(lobby, who.id) >= 0) return { lobby };
  const open = openSeats(lobby);
  if (!open.length) return { error: 'That lobby is full.' };
  const hostSide = lobby.seats[seatOf(lobby, lobby.hostId)]?.side;
  const seat = open.includes(wantedSeat)
    ? wantedSeat
    : (open.find((i) => lobby.seats[i]!.side === hostSide) ?? open[0]);
  return { lobby: { ...lobby, seats: lobby.seats.map((s, i) => (i === seat ? { ...s, player: sit(who) } : s)) } };
}

/** The next player becomes host if the host leaves. The lobby is null once it is empty. */
export function leave(lobby: Lobby, id: string): Lobby | null {
  const seats = lobby.seats.map((seat) => (seat.player?.id === id ? { ...seat, player: null } : seat));
  const next = seats.find((seat) => seat.player)?.player;
  if (!next) return null;
  return { ...lobby, seats, hostId: lobby.hostId === id ? next.id : lobby.hostId };
}

export function remove(lobby: Lobby, byId: string, id: string): Result {
  if (byId !== lobby.hostId) return { error: 'Only the host can remove players.' };
  const left = byId === id ? null : leave(lobby, id);
  return left ? { lobby: left } : { error: 'Leave the lobby instead.' };
}

export function move(lobby: Lobby, id: string, to: number): Result {
  const player = players(lobby).find((p) => p.id === id);
  if (!player || !openSeats(lobby).includes(to)) return { error: 'That seat is taken.' };
  const seats = lobby.seats.map((seat, i) => {
    if (i === to) return { ...seat, player: sit(player) };
    return seat.player?.id === id ? { ...seat, player: null } : seat;
  });
  return { lobby: { ...lobby, seats } };
}

export function rename(lobby: Lobby, id: string, name: string): Lobby {
  const seats = lobby.seats.map((seat) => (seat.player?.id === id ? { ...seat, player: { ...seat.player, name } } : seat));
  return { ...lobby, seats };
}

export function setReady(lobby: Lobby, id: string, ready: boolean): Lobby {
  const seats = lobby.seats.map((seat) =>
    seat.player?.id === id ? { ...seat, player: { ...seat.player, ready } } : seat,
  );
  return { ...lobby, seats };
}

/**
 * Keeps everyone on their side where there is room, and clears ready, because
 * people agreed to play the old mode. A new seat is as hard as the last one on its side.
 */
export function setMode(lobby: Lobby, byId: string, mode: Mode): Result {
  if (byId !== lobby.hostId) return { error: 'Only the host can change the mode.' };
  if (mode === lobby.mode) return { lobby };
  const seats = emptySeats(mode, (side, place) => {
    const old = lobby.seats.filter((seat) => seat.side === side);
    return (old[place] ?? old.at(-1)!).difficulty;
  });
  const room = seats.filter((seat) => !seat.computer).length;
  if (players(lobby).length > room) {
    return { error: `${MODES[mode].label} has room for ${room}. Someone needs to leave first.` };
  }
  const isFree = (seat: Seat) => !seat.player && !seat.computer;
  const displaced: LobbyPlayer[] = [];
  for (const { side, player } of lobby.seats) {
    if (!player) continue;
    const seat = seats.find((s) => isFree(s) && s.side === side);
    if (seat) seat.player = sit(player);
    else displaced.push(player);
  }
  for (const player of displaced) seats.find(isFree)!.player = sit(player);
  return { lobby: { ...lobby, mode, seats } };
}

export function setAccess(lobby: Lobby, byId: string, access: Access): Result {
  if (byId !== lobby.hostId) return { error: 'Only the host can change who can join.' };
  return { lobby: { ...lobby, access } };
}

export function setDifficulty(lobby: Lobby, byId: string, at: number, difficulty: Difficulty): Result {
  if (byId !== lobby.hostId) return { error: 'Only the host can change how hard the computer plays.' };
  return { lobby: { ...lobby, seats: lobby.seats.map((seat, i) => (i === at ? { ...seat, difficulty } : seat)) } };
}

/** The host starts the match, so the host never has to press ready. */
export const waitingOn = (lobby: Lobby): LobbyPlayer[] =>
  players(lobby).filter(({ id, ready }) => id !== lobby.hostId && !ready);

/** The match everyone will play. The computer takes every seat without a person. */
export function start(lobby: Lobby, byId: string, seed: number): { setup: MatchSetup } | Failure {
  if (byId !== lobby.hostId) return { error: 'Only the host can start.' };
  const waiting = waitingOn(lobby);
  if (waiting.length) return { error: `Waiting for ${waiting.map((p) => p.name).join(' and ')} to ready up.` };
  return {
    setup: {
      seed,
      players: lobby.seats.map(({ side, player, difficulty }, i) =>
        player
          ? { id: player.id, name: player.name, side, control: 'human' }
          : { id: `computer-${i}`, name: 'Computer', side, control: 'bot', difficulty },
      ),
    },
  };
}

/** Does what the player with this id asked for, if they may. */
export function act(lobby: Lobby, byId: string, action: Action): Result {
  switch (action.type) {
    case 'move':
      return move(lobby, byId, action.seat);
    case 'mode':
      return setMode(lobby, byId, action.mode);
    case 'access':
      return setAccess(lobby, byId, action.access);
    case 'difficulty':
      return setDifficulty(lobby, byId, action.seat, action.difficulty);
    case 'remove':
      return remove(lobby, byId, action.id);
    case 'ready':
      return { lobby: setReady(lobby, byId, action.ready) };
    case 'rename': {
      const name = cleanName(action.name);
      return name ? { lobby: rename(lobby, byId, name) } : { error: 'A name needs at least one letter.' };
    }
  }
}
