// Lobby rules. Pure functions with no screen or network code, so the same file
// can run on every player's machine and in tests. Every action takes a lobby and
// returns { lobby } with the new state, or { error } with a sentence to show.

export const MODES = {
  team: { label: '2v2', perSide: 2, note: 'Two against two on one lane' },
  duel: { label: '1v1', perSide: 1, note: 'One against one' },
  coop: { label: 'Co-op', perSide: 2, note: 'You and a friend against the computer' },
};

export const ACCESS = {
  friends: { label: 'Friends can join', note: 'Your friends can join from their list' },
  invite: { label: 'Invite only', note: 'Only people you invite, or who have the code' },
  open: { label: 'Open to anyone', note: 'Strangers can find this lobby too' },
};

export const SIDES = ['machines', 'nature'];

// No 0/O or 1/I, so a code can be read aloud without mistakes.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function makeCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)];
  return code;
}

// Accepts what people really type: lower case, spaces, dashes.
export function readCode(text) {
  const code = String(text).toUpperCase().replace(/[\s-]/g, '');
  const valid = code.length === CODE_LENGTH && [...code].every((c) => CODE_CHARS.includes(c));
  return valid ? code : null;
}

function emptySeats(mode) {
  const seats = [];
  for (const side of SIDES) {
    for (let i = 0; i < MODES[mode].perSide; i++) {
      seats.push({ side, player: null, computer: mode === 'coop' && side === 'nature' });
    }
  }
  return seats;
}

export function createLobby({ id, code, host, mode = 'team', access = 'friends' }) {
  const seats = emptySeats(mode);
  seats[0].player = { id: host.id, name: host.name, ready: false };
  return { id, code, hostId: host.id, mode, access, seats };
}

export const players = (lobby) => lobby.seats.filter((s) => s.player).map((s) => s.player);
export const openSeats = (lobby) =>
  lobby.seats.map((s, i) => (!s.player && !s.computer ? i : -1)).filter((i) => i >= 0);
export const seatOf = (lobby, id) => lobby.seats.findIndex((s) => s.player?.id === id);

const withSeats = (lobby, seats) => ({ lobby: { ...lobby, seats } });

// Takes the wanted seat if it is free. Otherwise sits next to the host if possible.
export function join(lobby, player, wantedSeat = -1) {
  if (seatOf(lobby, player.id) >= 0) return { lobby };
  const open = openSeats(lobby);
  if (!open.length) return { error: 'That lobby is full.' };
  const hostSide = lobby.seats[seatOf(lobby, lobby.hostId)]?.side;
  const seat = open.includes(wantedSeat)
    ? wantedSeat
    : open.find((i) => lobby.seats[i].side === hostSide) ?? open[0];
  return withSeats(lobby, lobby.seats.map((s, i) =>
    i === seat ? { ...s, player: { id: player.id, name: player.name, ready: false } } : s));
}

// When the host leaves, the next player becomes host. Returns lobby: null when empty.
export function leave(lobby, id) {
  const seats = lobby.seats.map((s) => (s.player?.id === id ? { ...s, player: null } : s));
  const left = seats.filter((s) => s.player).map((s) => s.player);
  if (!left.length) return { lobby: null };
  const hostId = lobby.hostId === id ? left[0].id : lobby.hostId;
  return { lobby: { ...lobby, seats, hostId } };
}

export function remove(lobby, byId, id) {
  if (byId !== lobby.hostId) return { error: 'Only the host can remove players.' };
  if (byId === id) return { error: 'Leave the lobby instead.' };
  return leave(lobby, id);
}

export function move(lobby, id, to) {
  const from = seatOf(lobby, id);
  if (from < 0 || !openSeats(lobby).includes(to)) return { error: 'That seat is taken.' };
  const player = { ...lobby.seats[from].player, ready: false };
  return withSeats(lobby, lobby.seats.map((s, i) =>
    i === from ? { ...s, player: null } : i === to ? { ...s, player } : s));
}

export function setReady(lobby, id, ready) {
  return withSeats(lobby, lobby.seats.map((s) =>
    s.player?.id === id ? { ...s, player: { ...s.player, ready } } : s));
}

// Keeps everyone on their side where there is room, and clears ready, because
// people agreed to play the old mode.
export function setMode(lobby, byId, mode) {
  if (byId !== lobby.hostId) return { error: 'Only the host can change the mode.' };
  if (mode === lobby.mode) return { lobby };
  const seats = emptySeats(mode);
  const room = seats.filter((s) => !s.computer).length;
  const seated = lobby.seats.filter((s) => s.player);
  if (seated.length > room) {
    return { error: `${MODES[mode].label} has room for ${room}. Someone needs to leave first.` };
  }
  const free = (side) => seats.findIndex((s) => !s.player && !s.computer && (!side || s.side === side));
  const waiting = [];
  for (const { side, player } of seated) {
    const i = free(side);
    if (i < 0) waiting.push(player);
    else seats[i].player = { ...player, ready: false };
  }
  for (const player of waiting) seats[free()].player = { ...player, ready: false };
  return { lobby: { ...lobby, mode, seats } };
}

export function setAccess(lobby, byId, access) {
  if (byId !== lobby.hostId) return { error: 'Only the host can change who can join.' };
  return { lobby: { ...lobby, access } };
}

// The host starts, so the host never has to press ready.
export function waitingOn(lobby) {
  return players(lobby).filter((p) => p.id !== lobby.hostId && !p.ready);
}

export function start(lobby, byId) {
  if (byId !== lobby.hostId) return { error: 'Only the host can start.' };
  const waiting = waitingOn(lobby);
  if (waiting.length) return { error: `Waiting for ${waiting.map((p) => p.name).join(' and ')} to ready up.` };
  return { roster: roster(lobby) };
}

// Who plays each seat. The computer takes every seat without a person.
export const roster = (lobby) =>
  lobby.seats.map((s) => ({ side: s.side, id: s.player?.id ?? null, name: s.player?.name ?? 'Computer' }));
