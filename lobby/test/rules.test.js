import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';

const p = (id) => ({ id, name: id.toUpperCase() });
const fresh = (mode) => R.createLobby({ id: '1', code: 'ABC234', host: p('a'), mode });
const add = (lobby, id, seat) => R.join(lobby, p(id), seat).lobby;

test('codes survive being typed badly, and bad codes are refused', () => {
  assert.equal(R.readCode(' abc-2 34'), 'ABC234');
  assert.equal(R.readCode('ABC10O'), null);
  assert.equal(R.readCode('ABC'), null);
  for (let i = 0; i < 200; i++) { const c = R.makeCode(); assert.equal(R.readCode(c), c); }
});

test('a friend sits beside the host unless a seat was picked', () => {
  assert.equal(R.seatOf(add(fresh(), 'b'), 'b'), 1);
  assert.equal(R.seatOf(add(fresh(), 'b', 3), 'b'), 3);
});

test('joining twice changes nothing, and a full lobby refuses', () => {
  let l = add(fresh('duel'), 'b');
  assert.equal(R.players(add(l, 'b')).length, 2);
  assert.match(R.join(l, p('c')).error, /full/);
});

test('co-op never seats people on the computer side', () => {
  const l = add(fresh('coop'), 'b', 3);
  assert.equal(R.seatOf(l, 'b'), 1);
  assert.match(R.join(l, p('c')).error, /full/);
  assert.ok(R.move(l, 'b', 2).error);
});

test('host leaving hands the lobby on, last one out closes it', () => {
  const l = R.leave(add(fresh(), 'b'), 'a').lobby;
  assert.equal(l.hostId, 'b');
  assert.equal(R.leave(l, 'b').lobby, null);
});

test('changing mode keeps everyone, clears ready, and refuses when too small', () => {
  let l = R.setReady(add(fresh(), 'b'), 'b', true).lobby;
  l = R.setMode(l, 'a', 'duel').lobby;
  assert.deepEqual(l.seats.map((s) => s.player.id), ['a', 'b']);
  assert.equal(l.seats[1].player.ready, false);
  const three = add(add(fresh(), 'b'), 'c');
  assert.match(R.setMode(three, 'a', 'duel').error, /room for 2/);
});

test('start waits for everyone but the host, then the computer fills in', () => {
  let l = add(fresh(), 'b');
  assert.match(R.start(l, 'a').error, /Waiting for B/);
  assert.match(R.start(l, 'b').error, /host/);
  l = R.setReady(l, 'b', true).lobby;
  assert.deepEqual(R.start(l, 'a').roster.map((r) => r.name), ['A', 'B', 'Computer', 'Computer']);
});

test('only the host can remove, change mode or change access', () => {
  const l = add(fresh(), 'b');
  assert.ok(R.remove(l, 'b', 'a').error);
  assert.ok(R.setMode(l, 'b', 'duel').error);
  assert.ok(R.setAccess(l, 'b', 'open').error);
  assert.equal(R.players(R.remove(l, 'a', 'b').lobby).length, 1);
});

test('moving to a taken seat is refused and moving clears ready', () => {
  let l = R.setReady(add(fresh(), 'b'), 'b', true).lobby;
  assert.ok(R.move(l, 'b', 0).error);
  l = R.move(l, 'b', 2).lobby;
  assert.equal(l.seats[2].player.ready, false);
  assert.equal(l.seats[1].player, null);
});
