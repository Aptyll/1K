import { expect, test } from 'vitest';
import type { ClientMessage, Command, LobbyAction, ServerMessage } from '@contracts';
import { readMessage } from './check';
import { AWAY_MS, MAX_MATCH_MS, Room } from './room';

function setUp() {
  let now = 0;
  const inbox: Record<string, ServerMessage[]> = {};
  const room = new Room((id, message) => (inbox[id] ??= []).push(message), () => 7, () => now);
  const player = (id: string, proof = `proof-${id}`) => ({ id, name: id, proof });
  return {
    room,
    player,
    act: (id: string, action: LobbyAction) => room.receive(id, { type: 'lobby', action }),
    build: (playerId: string, plot: number) =>
      room.receive(playerId, { type: 'command', command: { type: 'build', playerId, building: 'robot-foundry', plot } }),
    last: <T extends ServerMessage['type']>(id: string, type: T) =>
      inbox[id]?.findLast((m): m is Extract<ServerMessage, { type: T }> => m.type === type),
    pass(ms: number) {
      now += ms;
      room.advance();
    },
  };
}

/** Two people, both ready, in a match. */
function setUpMatch() {
  const game = setUp();
  game.room.enter(game.player('ann'), 'ABC234');
  game.room.enter(game.player('bob'));
  game.act('bob', { type: 'ready', ready: true });
  game.act('ann', { type: 'start' });
  return game;
}

test('a lobby opens once, and others join by its code', () => {
  const { room, player, last } = setUp();
  expect(room.enter(player('bob'))).toMatch(/no longer open/);
  expect(room.enter(player('ann'), 'ABC234')).toBeNull();
  expect(room.enter(player('bob'))).toBeNull();
  expect(last('ann', 'lobby')!.lobby.seats.map((s) => s.player?.id)).toEqual(['ann', 'bob', undefined, undefined]);
});

test('nobody can take over a player without their secret, and nobody else is told it', () => {
  const { room, player, last } = setUp();
  room.enter(player('ann'), 'ABC234');
  expect(room.enter(player('ann', 'wrong'))).toMatch(/somebody else/i);
  expect(JSON.stringify(last('ann', 'lobby'))).not.toContain('proof');
});

test('both players get the same match and the same commands on the same ticks', () => {
  const { build, last, pass } = setUpMatch();
  expect(last('ann', 'match')).toEqual(last('bob', 'match'));
  expect(last('ann', 'match')!.setup.seed).toBe(7);
  pass(100);
  build('bob', 3);
  build('ann', 3);
  pass(100);
  const ticks = last('ann', 'ticks')!;
  expect(ticks).toEqual(last('bob', 'ticks'));
  expect(ticks.closedTicks).toBe(4);
  expect(ticks.commands.map(([tick, c]) => [tick, c.playerId])).toEqual([[2, 'bob'], [2, 'ann']]);
});

test('the computer plays for a dropped player, who gets the whole match on return', () => {
  const { room, player, build, last, pass } = setUpMatch();
  build('ann', 1);
  pass(100);
  room.dropped('bob');
  pass(100);
  expect(last('ann', 'ticks')!.commands).toEqual([[2, { type: 'set-control', playerId: 'bob', control: 'bot' }]]);
  pass(5000);
  expect(room.enter(player('bob'))).toBeNull();
  const again = last('bob', 'match')!;
  expect(again.closedTicks).toBe(104);
  expect(again.log).toHaveLength(2);
  pass(100);
  expect(last('bob', 'ticks')!.commands).toEqual([[104, { type: 'set-control', playerId: 'bob', control: 'human' }]]);
});

test('a seat is kept for a while, then given up, and the last one out closes the lobby', () => {
  const { room, player, pass } = setUp();
  room.enter(player('ann'), 'ABC234');
  room.enter(player('bob'));
  room.dropped('ann');
  expect(room.sweep()).toBe(AWAY_MS);
  expect(room.state!.lobby.hostId).toBe('ann');
  pass(AWAY_MS);
  expect(room.sweep()).toBeNull();
  expect(room.state!.lobby.hostId).toBe('bob');
  room.receive('bob', { type: 'goodbye' });
  expect(room.state).toBeNull();
});

test('the match ends when nobody is in it, and only then can another start', () => {
  const { room, act, last } = setUpMatch();
  room.receive('ann', { type: 'match-left' });
  act('bob', { type: 'ready', ready: true });
  act('ann', { type: 'start' });
  expect(last('ann', 'notice')!.text).toMatch(/still being played/);
  room.receive('bob', { type: 'match-left' });
  expect(room.playing).toBe(false);
  act('ann', { type: 'start' });
  expect(room.playing).toBe(true);
});

test('machines that disagree are noticed', () => {
  const { room, last, pass } = setUpMatch();
  pass(1000);
  room.receive('ann', { type: 'checksum', tick: 10, value: 1 });
  room.receive('bob', { type: 'checksum', tick: 10, value: 1 });
  expect(last('ann', 'out-of-sync')).toBeUndefined();
  room.receive('ann', { type: 'checksum', tick: 20, value: 1 });
  room.receive('bob', { type: 'checksum', tick: 20, value: 2 });
  expect(last('ann', 'out-of-sync')).toEqual({ type: 'out-of-sync', tick: 20 });
});

test('a removed player is told, and cannot act any more', () => {
  const { room, act, last } = setUpMatch();
  act('ann', { type: 'remove', id: 'bob' });
  expect(last('bob', 'closed')).toBeDefined();
  act('bob', { type: 'rename', name: 'Ghost' });
  expect(JSON.stringify(room.state)).not.toContain('Ghost');
});

test('every command a player can give arrives complete', () => {
  const playerId = 'ann-ann-ann';
  // The type check fails here when a command or an optional field is added, as a reminder to let it through in check.ts.
  const commands: { [T in Exclude<Command['type'], 'set-control'>]: Required<Extract<Command, { type: T }>> } = {
    build: { type: 'build', playerId, building: 'robot-foundry', plot: 3 },
    upgrade: { type: 'upgrade', playerId, buildingId: 5, elite: true },
    sell: { type: 'sell', playerId, buildingId: 5 },
    order: { type: 'order', playerId, unitIds: [1, 2], order: 'attack', x: 3, z: -4.5, targetId: 9, queued: true },
    rally: { type: 'rally', playerId, buildingIds: [5], point: { x: 1, z: 2 } },
    surrender: { type: 'surrender', playerId },
  };
  const smaller: Command[] = [
    { type: 'upgrade', playerId, buildingId: 5 },
    { type: 'order', playerId, unitIds: [1], order: 'stop' },
    { type: 'rally', playerId, buildingIds: [5], point: null },
  ];
  for (const command of [...Object.values(commands), ...smaller]) {
    const message: ClientMessage = { type: 'command', command };
    expect(readMessage(JSON.stringify(message), playerId)).toStrictEqual(message);
  }
});

test('nobody is left in a match that the server stopped', () => {
  const { room, player, last, pass } = setUpMatch();
  pass(MAX_MATCH_MS + 1);
  expect(room.playing).toBe(false);
  expect(last('ann', 'match-closed')!.reason).toMatch(/90 minutes/);
  room.dropped('bob');
  room.enter(player('bob'));
  expect(last('bob', 'match-closed')!.reason).toMatch(/no longer running/);
});

test('messages are rebuilt, so nobody can act for somebody else or send rubbish', () => {
  const read = (message: unknown) => readMessage(JSON.stringify(message), 'ann-ann-ann');
  const command = { type: 'build', playerId: 'bob', building: 'b', plot: 1, extra: 1 };
  expect(read({ type: 'command', command })).toEqual({
    type: 'command', command: { type: 'build', playerId: 'ann-ann-ann', building: 'b', plot: 1 },
  } satisfies ClientMessage);
  for (const bad of [
    null, [], 'x', { type: 'nope' }, { type: 'command' },
    { type: 'command', command: { ...command, plot: 'x' } },
    { type: 'command', command: { type: 'order', unitIds: null, order: 'move' } },
    { type: 'command', command: { type: 'order', unitIds: [1], order: 'attack', x: 1e9, z: 0 } },
    { type: 'command', command: { type: 'order', unitIds: [1], order: 'attack', targetId: 1.5 } },
    { type: 'command', command: { type: 'order', unitIds: [1], order: 'stop', queued: 'yes' } },
    { type: 'command', command: { type: 'set-control', playerId: 'bob', control: 'bot' } },
    { type: 'lobby', action: { type: 'mode', mode: 'toString' } },
    { type: 'lobby', action: { type: 'difficulty', seat: 1, difficulty: 'toString' } },
    { type: 'hello', version: 1, id: 'computer-1', secret: 'x'.repeat(30), name: 'a', difficulty: 'easy' },
  ]) expect(read(bad)).toBeNull();
  expect(readMessage('{', 'ann-ann-ann')).toBeNull();
});

test('a new lobby starts with the difficulty its host brings', () => {
  const { room, player } = setUp();
  room.enter({ ...player('ann'), difficulty: 'easy' }, 'ABC234');
  room.enter({ ...player('bob'), difficulty: 'hard' });
  expect(room.state!.lobby.seats.every((seat) => seat.difficulty === 'easy')).toBe(true);
});
