import type { BuildOption, BuildingState, MatchState, PlotPreview, Role, Side, UnitState } from '@contracts';
import { describe, expect, it } from 'vitest';
import { Catalog, describePlot, describeSelection, describeShortfall, listOf, shortfall } from './view';

const option = (side: Side, role: Role, more: Partial<BuildOption> = {}): BuildOption => ({
  building: `${side}-${role}-building`, name: role, side, role, cost: 60, spawns: role === 'harvester' ? null : `${side}-${role}`,
  count: 2, everyBeats: 1, elite: null, description: '', beats: null, losesTo: null, maxLevel: 3, ...more,
});
const catalog = new Catalog([
  option('robots', 'tank', { beats: 'shooter', losesTo: 'giant' }), option('robots', 'shooter'),
  option('robots', 'giant', { everyBeats: 2 }), option('robots', 'harvester'), option('nature', 'tank'),
]);

let nextId = 1;
const building = (role: Role, more: Partial<BuildingState> = {}): BuildingState => ({
  id: nextId++, type: `${more.side ?? 'robots'}-${role}-building`, role, side: 'robots', ownerId: 'me', plot: 3, shielded: false, hp: 50, maxHp: 100,
  level: 1, rally: null, links: [], growth: 0, strength: 1, upgradeCost: 60, sellValue: 30, ...more,
});
const unit = (role: Role, more: Partial<UnitState> = {}): UnitState => ({
  id: nextId++, type: `robots-${role}`, role, side: 'robots', ownerId: 'me', x: 0, z: 0, dirX: 1, dirZ: 0, hp: 10, maxHp: 20,
  action: 'move', order: 'march', goal: null, ...more,
});
const matchWith = (gold: number, buildings: BuildingState[], units: UnitState[] = []) =>
  ({ players: [{ id: 'me', side: 'robots', gold, income: 40, surrendered: false }], buildings, units }) as unknown as MatchState;
const preview = (more: Partial<PlotPreview> = {}): PlotPreview => ({ problem: null, fits: true, linksTo: [], shielded: false, pay: 0, strength: 1, ...more });
const select = (match: MatchState, ids: number[], pay = 0, subgroup: string | null = null) =>
  describeSelection(ids, { match, catalog, localPlayerId: 'me', subgroup, preview: () => preview({ pay }) })!;

describe('shortfall', () => {
  it('counts the waves until the player can pay', () => {
    expect(shortfall({ gold: 60, income: 40 }, 60)).toBeNull();
    expect(shortfall({ gold: 20, income: 40 }, 60)).toEqual({ gold: 40, waves: 1 });
    expect(shortfall({ gold: 19, income: 40 }, 60)).toEqual({ gold: 41, waves: 2 });
    expect(describeShortfall({ gold: 5, waves: null })).toBe('5 more gold needed');
  });
});

it('lists names once each', () => {
  expect(listOf(['Tank', 'Giant', 'Tank', 'Runner'])).toBe('Tank, Giant and Runner');
});

describe('a selected building', () => {
  it('says what it sends at its level, and what its links give', () => {
    const giant = building('giant');
    const tank = building('tank', { level: 2, links: [giant.id], strength: 1.06 });
    const view = select(matchWith(100, [giant, tank]), [tank.id]);
    expect(view.lines).toContain('Sends 4 every wave');
    expect(view.lines).toContain('Linked to giant: +6% health and damage');
    expect(view.actions.map(({ id, gold, disabled }) => [id, gold, disabled])).toEqual([['upgrade', -60, false], ['sell', 30, false]]);
  });

  it('includes level and strength in what a harvester pays', () => {
    const harvester = building('harvester', { level: 2, strength: 1.5 });
    expect(select(matchWith(0, [harvester]), [harvester.id], 10).lines[0]).toBe('+30 gold every wave');
  });

  it('cannot be upgraded without the gold, or at the top level', () => {
    const low = building('tank');
    const top = building('tank', { level: 3, upgradeCost: null });
    const match = matchWith(10, [low, top]);
    expect(select(match, [low.id]).actions[0]).toMatchObject({ disabled: true, help: '50 more gold needed, about 2 waves away' });
    expect(select(match, [top.id]).actions[0]).toMatchObject({ disabled: true, gold: null });
  });

  it('gives no buttons for what belongs to someone else', () => {
    const enemy = building('tank', { side: 'nature', ownerId: 'them' });
    expect(select(matchWith(100, [enemy]), [enemy.id])).toMatchObject({ ownerId: 'them', actions: [] });
  });
});

it('says next to the health whether a selected building can be destroyed', () => {
  const [safe, forward] = [building('tank', { shielded: true }), building('tank')];
  const match = matchWith(0, [safe, forward]);
  expect(select(match, [safe.id]).safety).toBe('Protected by the core');
  expect(select(match, [forward.id]).safety).toBe('Can be destroyed');
});

describe('selected units', () => {
  it('names what one beats and falls to, and its order', () => {
    const tank = unit('tank', { order: 'hold' });
    expect(select(matchWith(0, [], [tank]), [tank.id]).lines).toEqual(['Beats shooter. Falls to giant', 'Holding position']);
  });

  it('groups several by kind, with the highlighted kind marked', () => {
    const units = [unit('tank'), unit('shooter'), unit('tank')];
    const view = select(matchWith(0, [], units), units.map(({ id }) => id), 0, 'robots-tank');
    expect(view).toMatchObject({ title: '3 units', hp: 30, maxHp: 60 });
    expect(view.groups.map(({ name, ids, active }) => [name, ids.length, active])).toEqual([['shooter', 1, false], ['tank', 2, true]]);
  });
});

describe('a plot under the pointer', () => {
  const tank = building('tank');
  const context = (gold: number) => ({ match: matchWith(gold, [tank]), catalog, localPlayerId: 'me' });

  it('says why it is refused, before mentioning gold', () => {
    const note = describePlot(option('robots', 'shooter'), preview({ fits: false, problem: 'Plot is taken' }), context(0));
    expect(note).toEqual({ text: 'Plot is taken', tone: 'bad', safety: null });
  });

  it('says what it would give', () => {
    expect(describePlot(option('robots', 'harvester'), preview({ pay: 11 }), context(100)).text).toBe('+11 gold every wave, paid back in 6 waves');
    expect(describePlot(option('robots', 'shooter'), preview({ linksTo: [tank.id], strength: 1.06 }), context(100)).text)
      .toBe('Links with tank: +6% health and damage');
    expect(describePlot(option('robots', 'shooter'), preview(), context(100)).text).toBeNull();
  });

  it('says whether the enemy could destroy a building there, even without the gold for it', () => {
    const safety = (shielded: boolean, gold: number) => describePlot(option('robots', 'shooter'), preview({ shielded }), context(gold)).safety?.text;
    expect(safety(true, 100)).toBe('Protected by the core');
    expect(safety(false, 0)).toBe('Can be destroyed');
  });
});
