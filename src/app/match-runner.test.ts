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
    previewBuild: () => ({ problem: null, linksTo: [], pay: 0 }),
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

test('a local command is delivered once', () => {
  const channel = createLocalChannel();
  const command: Command = { type: 'build', playerId: 'a', building: 'b', plot: 0 };
  channel.send(command);
  expect(channel.poll(0)).toEqual([command]);
  expect(channel.poll(1)).toEqual([]);
});
