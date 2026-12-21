import { expect, test } from 'vitest';
import type { Command, MatchSetup } from '@contracts';
import { createSimulation } from './simulation';
import { BUILDINGS, UNITS } from './stats';

const setup: MatchSetup = {
  seed: 7,
  players: [
    { id: 'a', name: 'A', side: 'robots', control: 'human' },
    { id: 'b', name: 'B', side: 'nature', control: 'bot' },
  ],
};
const build = (slot: number, building = 'robot-foundry'): Command => ({ type: 'build', playerId: 'a', building, slot });

function play(ticks: number, commands: Record<number, Command[]> = {}) {
  const simulation = createSimulation(setup);
  const events = [];
  for (let tick = 0; tick < ticks; tick++) events.push(...simulation.step(commands[tick] ?? []));
  return { simulation, events };
}

test('the same setup and commands give the same match', () => {
  const commands = { 0: [build(0)], 40: [build(1)], 400: [build(2)] };
  const first = play(3000, commands);
  const second = play(3000, commands);
  expect(first.events.some((event) => event.type === 'unit-died')).toBe(true);
  expect(JSON.stringify(second)).toBe(JSON.stringify(first));
});

test('an undefended base falls and the match ends', () => {
  const { simulation, events } = play(6000);
  expect(simulation.state.winner).toBe('nature');
  expect(events.filter((event) => event.type === 'match-won')).toHaveLength(1);
});

test('surrendering gives the match to the other side', () => {
  const { simulation, events } = play(5, { 2: [{ type: 'surrender', playerId: 'a' }], 3: [{ type: 'surrender', playerId: 'b' }] });
  expect(simulation.state.winner).toBe('nature');
  expect(events).toEqual([{ type: 'match-won', side: 'nature' }]);
});

test('commands that are not allowed change nothing', () => {
  const { simulation } = play(1, {
    0: [build(99), build(0.5), build(0, 'nature-grove'), build(0, 'missing'), { ...build(0), playerId: 'nobody' }],
  });
  expect(simulation.state.buildings).toEqual([]);
  const twice = play(1, { 0: [build(0), build(0)] }).simulation;
  expect(twice.state.buildings).toHaveLength(1);
});

test('every building spawns a unit that has stats', () => {
  for (const building of BUILDINGS.values()) expect(UNITS.has(building.spawns), building.id).toBe(true);
});
