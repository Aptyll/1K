import { expect, test } from 'vitest';
import * as rules from './lobby';
import type { Lobby, Mode, Result } from './lobby';

const who = (id: string) => ({ id, name: id.toUpperCase() });
const fresh = (mode?: Mode) => rules.createLobby({ id: '1', code: 'ABC234', host: who('a'), mode });
const errorOf = (result: object) => ('error' in result ? result.error : null);
function ok(result: Result): Lobby {
  if ('error' in result) throw new Error(result.error);
  return result.lobby;
}
const add = (lobby: Lobby, id: string, seat?: number) => ok(rules.join(lobby, who(id), seat));

test('names are trimmed, shortened, and refused when empty', () => {
  expect(rules.cleanName('  Copper \n Fern ')).toBe('Copper Fern');
  expect(rules.cleanName('a'.repeat(40))).toHaveLength(16);
  expect(rules.cleanName(' \u200b ')).toBeNull();
});

test('codes survive being typed badly, and bad codes are refused', () => {
  expect(rules.readCode(' abc-2 34')).toBe('ABC234');
  expect(rules.readCode('ABC10O')).toBeNull();
  expect(rules.readCode('ABC')).toBeNull();
  for (let i = 0; i < 200; i++) {
    const code = rules.makeCode();
    expect(rules.readCode(code)).toBe(code);
  }
});

test('an invite link leads back to its code', () => {
  const link = rules.inviteLink('https://example.com/play/?seed=5#top', 'ABC234');
  expect(link).toBe('https://example.com/play/?room=ABC234');
  expect(rules.readCode(`join me ${link}`)).toBe('ABC234');
});

test('a friend sits beside the host unless a seat was picked', () => {
  expect(rules.seatOf(add(fresh(), 'b'), 'b')).toBe(1);
  expect(rules.seatOf(add(fresh(), 'b', 3), 'b')).toBe(3);
});

test('joining twice changes nothing, and a full lobby refuses', () => {
  const lobby = add(fresh('duel'), 'b');
  expect(add(lobby, 'b')).toBe(lobby);
  expect(errorOf(rules.join(lobby, who('c')))).toMatch(/full/);
});

test('co-op never seats people on the computer side', () => {
  const lobby = add(fresh('coop'), 'b', 3);
  expect(rules.seatOf(lobby, 'b')).toBe(1);
  expect(errorOf(rules.join(lobby, who('c')))).toMatch(/full/);
  expect(errorOf(rules.move(lobby, 'b', 2))).toBeTruthy();
});

test('the host leaving hands the lobby on, and the last one out closes it', () => {
  const lobby = rules.leave(add(fresh(), 'b'), 'a')!;
  expect(lobby.hostId).toBe('b');
  expect(rules.leave(lobby, 'b')).toBeNull();
});

test('changing mode keeps everyone, clears ready, and refuses when too small', () => {
  const duel = ok(rules.setMode(rules.setReady(add(fresh(), 'b'), 'b', true), 'a', 'duel'));
  expect(duel.seats.map((seat) => seat.player?.id)).toEqual(['a', 'b']);
  expect(duel.seats[1]!.player!.ready).toBe(false);
  expect(errorOf(rules.setMode(add(add(fresh(), 'b'), 'c'), 'a', 'duel'))).toMatch(/room for 2/);
});

test('start waits for everyone but the host, then the computer fills in', () => {
  const lobby = add(fresh(), 'b');
  expect(errorOf(rules.start(lobby, 'a', 1))).toMatch(/Waiting for B/);
  expect(errorOf(rules.start(lobby, 'b', 1))).toMatch(/host/);
  expect(rules.start(rules.setReady(lobby, 'b', true), 'a', 7)).toEqual({
    setup: {
      seed: 7,
      players: [
        { id: 'a', name: 'A', side: 'robots', control: 'human' },
        { id: 'b', name: 'B', side: 'robots', control: 'human' },
        { id: 'computer-2', name: 'Computer', side: 'nature', control: 'bot', difficulty: 'normal' },
        { id: 'computer-3', name: 'Computer', side: 'nature', control: 'bot', difficulty: 'normal' },
      ],
    },
  });
});

test('only the host can remove, change mode or change access', () => {
  const lobby = add(fresh(), 'b');
  expect(errorOf(rules.remove(lobby, 'b', 'a'))).toBeTruthy();
  expect(errorOf(rules.setMode(lobby, 'b', 'duel'))).toBeTruthy();
  expect(errorOf(rules.setAccess(lobby, 'b', 'open'))).toBeTruthy();
  expect(rules.players(ok(rules.remove(lobby, 'a', 'b')))).toHaveLength(1);
});

test('moving to a taken seat is refused, and moving clears ready', () => {
  const lobby = rules.setReady(add(fresh(), 'b'), 'b', true);
  expect(errorOf(rules.move(lobby, 'b', 0))).toBeTruthy();
  const moved = ok(rules.move(lobby, 'b', 2));
  expect(moved.seats[1]!.player).toBeNull();
  expect(moved.seats[2]!.player).toEqual({ id: 'b', name: 'B', ready: false });
});

test('only the host sets how hard the computer plays, and people replace it', () => {
  const lobby = ok(rules.setDifficulty(add(fresh(), 'b'), 'a', 3, 'hard'));
  expect(errorOf(rules.setDifficulty(lobby, 'b', 2, 'easy'))).toMatch(/host/);
  const started = rules.start(rules.setReady(lobby, 'b', true), 'a', 1);
  if ('error' in started) throw new Error(started.error);
  expect(started.setup.players.map((p) => p.difficulty)).toEqual([undefined, undefined, 'normal', 'hard']);
});

test('a new mode keeps how hard each side was', () => {
  const lobby = ok(rules.setDifficulty(fresh('duel'), 'a', 1, 'hard'));
  expect(ok(rules.setMode(lobby, 'a', 'team')).seats.map((s) => s.difficulty)).toEqual(['normal', 'normal', 'hard', 'hard']);
});
