import { expect, test } from 'vitest';
import type { Command, MatchState, Simulation } from '@contracts';
import { createLocalChannel, createLocalSession } from './local-channel';
import { MatchRunner } from './match-runner';

/** One unit that moves 1 m along X every tick. */
function createFakeSimulation(): Simulation {
  const unit = { id: 1, type: 'u', side: 'robots', x: 0, z: 0, dirX: 1, dirZ: 0, hp: 1, maxHp: 1, action: 'move' } as const;
  const state = { tick: 0, winner: null, players: [], buildings: [], units: [{ ...unit }] } as unknown as MatchState;
  return {
    state,
    buildOptions: [],
    checksum: () => 0,
    previewBuild: () => ({ problem: null, fits: true, linksTo: [], shielded: false, strength: 1, pay: 0 }),
    step() {
      state.tick++;
      state.units[0]!.x += 1;
      return [];
    },
  };
}

test('positions are smoothed between fixed ticks', () => {
  const runner = new MatchRunner(createLocalSession(1), createFakeSimulation);
  expect(runner.advance(0.075).units[0]!.x).toBeCloseTo(0.5);
  expect(runner.simulation.state.tick).toBe(1);
});

test('the match waits while commands are late', () => {
  let arrived = false;
  const session = { ...createLocalSession(1), commands: { ...createLocalChannel(), poll: () => (arrived ? [] : null) } };
  const runner = new MatchRunner(session, createFakeSimulation);
  runner.advance(0.2);
  expect(runner.simulation.state.tick).toBe(0);
  arrived = true;
  runner.advance(0);
  expect(runner.simulation.state.tick).toBe(1);
});

test('a match with one person can pause, and carries on where it stopped', () => {
  const runner = new MatchRunner(createLocalSession(1), createFakeSimulation);
  runner.advance(0.075);
  const [first, second] = [runner.pause()!, runner.pause()!];
  expect(runner.advance(0.2).units[0]!.x).toBeCloseTo(0.5);
  first();
  runner.advance(0.2);
  expect(runner.simulation.state.tick).toBe(1);
  second();
  runner.advance(0.05);
  expect(runner.simulation.state.tick).toBe(2);
});

test('a match pauses for nobody when others play too, or when only computers play', () => {
  const session = createLocalSession(1);
  const [me, bot] = session.setup.players;
  const together = { ...session, setup: { ...session.setup, players: [me!, { ...bot!, control: 'human' as const }] } };
  const online = { ...session, commands: { ...createLocalChannel(), ready: () => 1 } };
  for (const each of [together, online, createLocalSession(1, true)]) expect(new MatchRunner(each, createFakeSimulation).pause()).toBeNull();
});

test('a local command is delivered once', () => {
  const channel = createLocalChannel();
  const command: Command = { type: 'build', playerId: 'a', building: 'b', plot: 0 };
  channel.send(command);
  expect(channel.poll(0)).toEqual([command]);
  expect(channel.poll(1)).toEqual([]);
});

function createRemoteSession(arrivedTicks: number) {
  const ready = (tick: number) => arrivedTicks - tick;
  const poll = (tick: number) => (tick < arrivedTicks ? [] : null);
  return { ...createLocalSession(1), commands: { ...createLocalChannel(), poll, ready } };
}

test('a player who fell behind catches up at once', () => {
  const runner = new MatchRunner(createRemoteSession(1000), createFakeSimulation, () => 0);
  const { units } = runner.advance(0.05);
  expect(runner.simulation.state.tick).toBe(998);
  expect(units[0]!.x).toBe(998);
});

test('catching up is spread over frames when it takes long', () => {
  let now = 0;
  const runner = new MatchRunner(createRemoteSession(1000), createFakeSimulation, () => now++);
  runner.advance(0);
  expect(runner.simulation.state.tick).toBeGreaterThan(1);
  expect(runner.simulation.state.tick).toBeLessThan(20);
});

test('a player who is only slightly behind keeps normal speed', () => {
  const runner = new MatchRunner(createRemoteSession(8), createFakeSimulation, () => 0);
  runner.advance(0.05);
  expect(runner.simulation.state.tick).toBe(1);
});

test('the checksum is reported every five seconds, also while catching up', () => {
  const reported: number[] = [];
  const session = createRemoteSession(250);
  const commands = { ...session.commands, report: (tick: number) => void reported.push(tick) };
  new MatchRunner({ ...session, commands }, createFakeSimulation, () => 0).advance(0.05);
  expect(reported).toEqual([100, 200]);
});
