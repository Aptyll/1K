import { FIELD } from '@contracts';
import type { MatchState, Side, UnitState } from '@contracts';
import { describe, expect, it } from 'vitest';
import { MatchView, findFront, formatTime } from './match-view';

const unit = (side: Side, x: number): UnitState => ({
  id: x, type: 'test', side, x, z: 0, dirX: 1, dirZ: 0, hp: 1, maxHp: 1, action: 'move',
});

const setup = {
  seed: 1,
  players: [
    { id: 'a', name: 'Ann', side: 'robots', control: 'human' },
    { id: 'b', name: 'Ben', side: 'robots', control: 'bot' },
    { id: 'c', name: 'Cy', side: 'nature', control: 'bot' },
  ],
} as const;

const createMatch = (): MatchState => ({
  tick: 0,
  winner: null,
  bases: { robots: { hp: 10, maxHp: 10 }, nature: { hp: 10, maxHp: 10 } },
  players: setup.players.map(({ id, side }) => ({ id, side, gold: 100 })),
  units: [],
  buildings: [],
});

describe('findFront', () => {
  it('is the middle of an empty field', () => {
    expect(findFront({ units: [] })).toBe(0);
  });

  it('is halfway between the leading units', () => {
    expect(findFront({ units: [unit('robots', -30), unit('robots', 10), unit('nature', 14), unit('nature', 40)] })).toBe(12);
  });

  it('moves towards a side that has no units', () => {
    expect(findFront({ units: [unit('robots', 20)] })).toBe((20 + FIELD.baseX) / 2);
  });
});

describe('MatchView', () => {
  it('measures income, and spending does not lower it', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' });
    const match = createMatch();
    let income = 0;
    for (match.tick = 0; match.tick < 400; match.tick++) {
      match.players[0]!.gold += match.tick === 390 ? -80 : 0.5;
      ({ income } = view.read(match, []));
    }
    expect(income).toBeCloseTo(10);
  });

  it('lists teammates, but not opponents or the local player', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' }).read(createMatch(), []);
    expect(view.teammates).toEqual([{ id: 'b', name: 'Ben', gold: 100 }]);
    expect(view.sides.robots.names).toEqual(['Ann', 'Ben']);
  });

  it('warns for a few seconds after a hit on the local core only', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' });
    const match = createMatch();
    expect(view.read(match, [{ type: 'base-hit', side: 'nature', damage: 1 }]).coreUnderAttack).toBe(false);
    expect(view.read(match, [{ type: 'base-hit', side: 'robots', damage: 1 }]).coreUnderAttack).toBe(true);
    match.tick = 200;
    expect(view.read(match, []).coreUnderAttack).toBe(false);
  });
});

it('formats time', () => {
  expect(formatTime(522)).toBe('8:42');
  expect(formatTime(5)).toBe('0:05');
});
