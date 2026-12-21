import { expect, test } from 'vitest';
import { FIELD, LAND, isHarvesterPlot, plotPosition } from '@contracts';
import type { Command, MatchEvent, MatchSetup, Simulation } from '@contracts';
import { duel } from './duel';
import { createSimulation } from './simulation';
import { BEATEN_BY, TUNING, UNIT_ROLES } from './tuning';

const setup = (control: 'human' | 'bot' = 'human'): MatchSetup => ({
  seed: 7,
  players: [
    { id: 'a', name: 'A', side: 'robots', control },
    { id: 'b', name: 'B', side: 'nature', control: 'bot' },
  ],
});
const quiet: MatchSetup = { seed: 7, players: setup().players.map((player) => ({ ...player, control: 'human' })) };

function run(simulation: Simulation, ticks: number, commands: Command[] = []): MatchEvent[] {
  const events = simulation.step(commands);
  for (let i = 1; i < ticks; i++) events.push(...simulation.step([]));
  return events;
}
const build = (plot: number, role = 'tank', playerId = 'a'): Command =>
  ({ type: 'build', playerId, plot, building: playerId === 'a' ? `robot-${role}-foundry` : `nature-${role}-grove` });
const BEAT = TUNING.beatSeconds * 20;

test('the same setup and commands give the same match', () => {
  const play = () => {
    const simulation = createSimulation(setup('bot'));
    return JSON.stringify([run(simulation, 6000), simulation.state, simulation.checksum()]);
  };
  expect(play()).toBe(play());
});

test('an undefended side loses all its shields, then the match', () => {
  const simulation = createSimulation(setup());
  const events = run(simulation, 20 * TUNING.timeLimitSeconds);
  expect(simulation.state.winner).toBe('nature');
  expect(events.filter(({ type }) => type === 'match-won')).toHaveLength(1);
});

test('surrendering gives the match to the other side', () => {
  const simulation = createSimulation(quiet);
  const events = run(simulation, 1, [{ type: 'surrender', playerId: 'a' }]);
  events.push(...run(simulation, 1, [{ type: 'surrender', playerId: 'b' }]));
  expect(events.filter(({ type }) => type === 'match-won')).toEqual([{ type: 'match-won', side: 'nature', reason: 'surrender' }]);
});

test('commands that are not allowed change nothing', () => {
  const simulation = createSimulation(quiet);
  const before = JSON.stringify(simulation.state.buildings);
  const bad = [
    build(LAND.strips * 3), build(0.5), build(2), build(18), build(24), build(-1), { ...build(0), playerId: 'nobody' }, { ...build(0), building: 'missing' },
    { type: 'order', playerId: 'a', order: 'move', x: NaN, z: 0, unitIds: [1] }, { type: 'order', playerId: 'a', order: 'hold' },
    { type: 'rally', playerId: 'a', point: null }, { type: 'upgrade', playerId: 'a', buildingId: 1 },
  ] as Command[];
  run(simulation, 1, bad);
  expect(JSON.stringify(simulation.state.buildings)).toBe(before);
  run(simulation, 1, [build(0, 'runner'), build(0, 'runner')]);
  expect(simulation.state.buildings).toHaveLength(1);
  run(simulation, 1, [{ type: 'sell', playerId: 'b', buildingId: simulation.state.buildings[0]!.id }]);
  expect(simulation.state.buildings).toHaveLength(1);
});

test('computer teammates do not keep a side that gave up in the match', () => {
  const simulation = createSimulation({ seed: 7, players: [...quiet.players, { id: 'c', name: 'C', side: 'robots', control: 'bot' }] });
  const events = run(simulation, 1, [{ type: 'surrender', playerId: 'a' }]);
  expect(events).toContainEqual({ type: 'match-won', side: 'nature', reason: 'surrender' });
});

test('buildings on the home strips take no harm, and those strips never change sides', () => {
  const simulation = createSimulation(quiet);
  run(simulation, 1, [build(0, 'tank', 'a'), build(24, 'tank', 'b')]);
  const [home, outside] = simulation.state.buildings;
  expect([home!.shielded, outside!.shielded]).toEqual([true, false]);
  run(simulation, 1, [{ type: 'sell', playerId: 'a', buildingId: home!.id }, build(0, 'harvester', 'a')]);
  const events = run(simulation, BEAT * 10);
  expect(events.some(({ type }) => type === 'base-hit')).toBe(true);
  expect(events.some(({ type }) => type === 'building-hit')).toBe(false);
  expect(simulation.state.land.border).toBe(LAND.homeStrips);
});

test('a breaking shield clears the land near its core, and the attacker keeps the rest', () => {
  const simulation = createSimulation(quiet);
  const { state } = simulation;
  run(simulation, 1, [build(24, 'tank', 'b')]);
  state.players[1]!.gold = 1000;
  state.land.border = 3;
  run(simulation, 1, [build(10, 'tank', 'b'), build(13, 'tank', 'b')]);
  expect(state.buildings).toHaveLength(3);
  state.bases.robots.hp = 0;
  const goldBefore = state.players[0]!.gold;
  const broken = run(simulation, 1).find((event) => event.type === 'shield-broken');
  expect(broken).toMatchObject({ side: 'robots', shieldsLeft: 2, gold: state.players[0]!.gold - goldBefore });
  expect(state.land.border).toBe(TUNING.core.blastStrips);
  expect(state.buildings.map(({ plot }) => plot)).toEqual([24, 13]);
});

test('units that reached the lane stay on it, unless their target is beside it', () => {
  const simulation = createSimulation({ seed: 3, players: quiet.players.map((player) => ({ ...player, control: 'bot' as const })) });
  const entered = new Set<number>();
  let samples = 0;
  let outside = 0;
  for (let i = 0; i < 20 * 180; i++) {
    simulation.step([]);
    const { units, buildings } = simulation.state;
    for (const { id, side, x, z } of units) {
      const beside = [
        ...buildings.map((b) => ({ side: b.side, ...plotPosition(b.plot) })),
        ...units.filter((other) => Math.abs(other.z) > FIELD.laneHalfWidth - 1),
      ].some((other) => other.side !== side && Math.abs(other.x - x) < 14);
      if (Math.abs(z) < 4) entered.add(id);
      else if (entered.has(id) && !beside && Math.abs(z) > FIELD.laneHalfWidth) outside++;
      samples++;
    }
  }
  expect(samples).toBeGreaterThan(10000);
  expect(outside / samples).toBeLessThan(0.03);
});

test('an upgrade sends one more set of units', () => {
  const simulation = createSimulation(quiet);
  run(simulation, 1, [build(15, 'runner')]);
  run(simulation, 1, [{ type: 'upgrade', playerId: 'a', buildingId: simulation.state.buildings[0]!.id }]);
  run(simulation, BEAT);
  expect(simulation.state.units).toHaveLength(TUNING.units.robots.runner.count * 2);
});

test('the last upgrade can send fewer, stronger units', () => {
  const simulation = createSimulation(quiet);
  const { state } = simulation;
  state.players[0]!.gold = 1000;
  run(simulation, 1, [build(15, 'runner')]);
  const [building] = state.buildings;
  const upgrade: Command = { type: 'upgrade', playerId: 'a', buildingId: building!.id, elite: true };
  run(simulation, 1, [upgrade]);
  expect(building).toMatchObject({ level: 2 });
  expect(building!.elite).toBeUndefined();
  run(simulation, 1, [upgrade]);
  expect(building).toMatchObject({ level: 3, elite: true });
  run(simulation, BEAT);
  const { count, hp } = TUNING.units.robots.runner;
  expect(state.units).toHaveLength(count * 2);
  expect(simulation.buildOptions.find(({ building: id }) => id === building!.type)!.elite).toEqual({ count: count * 2, power: TUNING.elitePower });
  expect(state.units[0]).toMatchObject({ elite: true, maxHp: hp * TUNING.elitePower });
});

test('robot neighbours of a different kind link, and nature grows', () => {
  const simulation = createSimulation(quiet);
  run(simulation, 1, [build(0, 'runner'), build(1), build(24, 'tank', 'b')]);
  const [runner, , grove] = simulation.state.buildings;
  expect(simulation.previewBuild('a', 'robot-shooter-foundry', 3)).toMatchObject({ linksTo: [runner!.id], strength: 1 + TUNING.linkBonus });
  expect(runner!.links).toHaveLength(1);
  expect(runner!.strength).toBeCloseTo(1 + TUNING.linkBonus);
  // Keep the units at home, so that the grove survives.
  run(simulation, 1, simulation.state.buildings.map(({ id, side }) => (
    { type: 'rally', playerId: side === 'robots' ? 'a' : 'b', buildingIds: [id], point: { x: side === 'robots' ? -45 : 45, z: 0 } })));
  run(simulation, BEAT * TUNING.growthBeats[0]!);
  expect(grove!.growth).toBe(1);
});

test('units follow move, hold and attack orders', () => {
  const simulation = createSimulation(quiet);
  run(simulation, 1, [build(15)]);
  run(simulation, BEAT);
  const unit = simulation.state.units[0]!;
  const order = (rest: Pick<Extract<Command, { type: 'order' }>, 'order' | 'x' | 'z'>): Command =>
    ({ type: 'order', playerId: 'a', unitIds: [unit.id], ...rest });
  run(simulation, 200, [order({ order: 'move', x: -30, z: 2 })]);
  expect(unit.x).toBeCloseTo(-30, -0.5);
  expect(unit.order).toBe('guard');
  run(simulation, 40, [order({ order: 'hold' })]);
  const { x } = unit;
  run(simulation, 40);
  expect(unit.x).toBeCloseTo(x, 1);
  run(simulation, 60, [order({ order: 'attack' })]);
  expect(unit.x).toBeGreaterThan(x + 4);
});

/** One robot shooter and one nature tank, standing still and far apart. */
function standoff() {
  const simulation = createSimulation(quiet);
  run(simulation, 1, [build(15, 'shooter'), build(24, 'tank', 'b')]);
  while (new Set(simulation.state.units.map(({ side }) => side)).size < 2) run(simulation, 1);
  const { units } = simulation.state;
  const [own, enemy] = [units.find(({ side }) => side === 'robots')!, units.find(({ side }) => side === 'nature')!];
  const others = units.filter((unit) => unit !== own && unit !== enemy);
  for (const unit of others) unit.hp = 0;
  Object.assign(own, { x: -30, z: 0 });
  Object.assign(enemy, { x: 10, z: 0, hp: 1e6, maxHp: 1e6 });
  const order = (rest: Omit<Extract<Command, { type: 'order' }>, 'type' | 'unitIds'>): Command =>
    ({ type: 'order', unitIds: [own.id], ...rest }) as Command;
  run(simulation, 1, [order({ playerId: 'a', order: 'hold' }), { ...order({ playerId: 'b', order: 'hold' }), unitIds: [enemy.id] } as Command]);
  return { simulation, own, enemy, order: (rest: Omit<Parameters<typeof order>[0], 'playerId'>) => order({ playerId: 'a', ...rest }) };
}

test('units follow and attack the enemy they are sent at', () => {
  const { simulation, own, enemy, order } = standoff();
  run(simulation, 1, [order({ order: 'attack', x: 10, z: 0, targetId: enemy.id })]);
  enemy.z = 6;
  enemy.x = 0;
  const events = run(simulation, 400);
  const hits = events.filter((event) => event.type === 'unit-attacked' && event.unitId === own.id);
  expect(hits.length).toBeGreaterThan(3);
  expect(hits.every((event) => event.type === 'unit-attacked' && event.targetId === enemy.id)).toBe(true);
  enemy.hp = 0;
  run(simulation, 2);
  expect(own.order).toBe('guard');
  expect(own.targetId).toBeUndefined();
});

test('an order at a target that is not a living enemy becomes an attack-move', () => {
  const { simulation, own, order } = standoff();
  for (const targetId of [own.id, 99999, NaN, 'x' as unknown as number]) {
    run(simulation, 1, [order({ order: 'attack', x: -20, z: 0, targetId })]);
    expect(own.order).toBe('march');
  }
});

test('an attack order at a shielded building becomes an attack-move', () => {
  const { simulation, own, order } = standoff();
  run(simulation, 1, [{ type: 'build', playerId: 'b', building: 'nature-harvester', plot: 41 }]);
  const building = simulation.state.buildings.find(({ plot }) => plot === 41)!;
  expect(building.shielded).toBe(true);
  run(simulation, 1, [order({ order: 'attack', x: -20, z: 0, targetId: building.id })]);
  expect(own.order).toBe('march');
});

test('queued orders run one after another, and a plain order clears them', () => {
  const { simulation, own, order } = standoff();
  run(simulation, 1, [
    order({ order: 'move', x: -34, z: 0 }), order({ order: 'move', x: -34, z: 5, queued: true }), order({ order: 'hold', queued: true }),
  ]);
  expect(own.queue).toHaveLength(2);
  run(simulation, 400);
  expect(own.order).toBe('hold');
  expect(own.queue).toBeUndefined();
  expect([own.x, own.z]).toEqual([expect.closeTo(-34, -0.5), expect.closeTo(5, -0.5)]);

  run(simulation, 1, Array.from({ length: 40 }, () => order({ order: 'move', x: -20, z: 0, queued: true })));
  expect(own.order).toBe('move');
  expect(own.queue).toHaveLength(16);
  run(simulation, 1, [order({ order: 'stop' })]);
  expect([own.order, own.queue]).toEqual(['guard', undefined]);
});

test('each unit loses clearly to the kind that beats it, on both sides', () => {
  for (const mine of ['robots', 'nature'] as const) {
    for (const theirs of ['robots', 'nature'] as const) {
      for (const role of UNIT_ROLES) {
        // Budgets that buy whole giants.
        const score = (duel(mine, role, theirs, BEATEN_BY[role], 760, 1) + duel(mine, role, theirs, BEATEN_BY[role], 1140, 3)) / 2;
        expect(score, `${mine} ${role} against ${theirs} ${BEATEN_BY[role]}`).toBeLessThan(-0.1);
      }
    }
  }
});

test('the computer takes over a seat and gives it back', () => {
  const simulation = createSimulation(quiet);
  run(simulation, 100, [{ type: 'set-control', playerId: 'a', control: 'bot' }]);
  const { length } = simulation.state.buildings;
  expect(length).toBeGreaterThan(0);
  run(simulation, BEAT * 3, [{ type: 'set-control', playerId: 'a', control: 'human' }]);
  expect(simulation.state.buildings).toHaveLength(length);
});

test('every harvester plot is on the camera side', () => {
  for (let plot = 0; plot < LAND.strips * 3; plot++) expect(plotPosition(plot).z > 0).toBe(isHarvesterPlot(plot));
});
