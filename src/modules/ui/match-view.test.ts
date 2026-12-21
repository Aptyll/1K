import type { BaseState, BuildOption, BuildingState, Difficulty, MatchSetup, MatchState, Side } from '@contracts';
import { describe, expect, it } from 'vitest';
import { MatchView, formatTime } from './match-view';

const setup = {
  seed: 1,
  players: [
    { id: 'a', name: 'Ann', side: 'robots', control: 'human' },
    { id: 'b', name: 'Ben', side: 'robots', control: 'bot' },
    { id: 'c', name: 'Cy', side: 'nature', control: 'bot' },
  ],
} as const;

const options = [{ cost: 50 }, { cost: 190 }] as BuildOption[];
const base = (): BaseState => ({ hp: 10, maxHp: 10, shields: 3, safeUntilTick: 0 });

const createMatch = (): MatchState => ({
  tick: 0,
  winner: null,
  beat: { everyTicks: 240, nextTick: 240 },
  endsAtTick: 14400,
  land: { border: 7, capture: 0 },
  cornered: { robots: 1, nature: 1 },
  bases: { robots: base(), nature: base() },
  players: setup.players.map(({ id, side }) => ({ id, side, gold: 100, income: 39, surrendered: false })),
  units: [],
  buildings: [],
});

describe('MatchView', () => {
  it('reads the border, the push on the next strip and the next wave', () => {
    const match = createMatch();
    Object.assign(match, { tick: 60, land: { border: 8, capture: -0.5 } });
    const view = new MatchView({ setup, localPlayerId: 'a' }, options).read(match, []);
    expect(view.frontX).toBe(7);
    expect(view.pushX).toBe(3.5);
    expect(view.wave).toBeCloseTo(0.25);
    expect(view.income).toBe(39);
  });

  it('lists teammates, but not opponents or the local player', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' }, options).read(createMatch(), []);
    expect(view.teammates).toEqual([{ id: 'b', name: 'Ben', gold: 100 }]);
    expect(view.sides.robots.names).toEqual(['Ann', 'Ben']);
  });

  it('offers one step above the weakest computer opponent, but only to somebody who plays alone', () => {
    type Player = MatchSetup['players'][number];
    const me: Player = { id: 'a', name: 'Ann', side: 'robots', control: 'human' };
    const bot = (side: Side, difficulty?: Difficulty): Player => ({ id: `${side}-${difficulty}`, name: 'Computer', side, control: 'bot', difficulty });
    const harder = (...others: Player[]) =>
      new MatchView({ setup: { seed: 1, players: [me, ...others] }, localPlayerId: 'a' }, options).read(createMatch(), []).harder;
    expect(harder(bot('nature', 'easy'))).toBe('normal');
    expect(harder(bot('nature'))).toBe('hard');
    expect(harder(bot('nature', 'hard'))).toBe('expert');
    expect(harder(bot('nature', 'expert'))).toBeNull();
    // A teammate's level does not matter.
    expect(harder(bot('robots', 'easy'), bot('nature', 'hard'), bot('nature', 'normal'))).toBe('hard');
    expect(harder({ ...me, id: 'b' }, bot('nature', 'easy'))).toBeNull();
  });

  it('warns for a few seconds after a hit on the local core only', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' }, options);
    const match = createMatch();
    expect(view.read(match, [{ type: 'base-hit', side: 'nature', damage: 1 }]).coreUnderAttack).toBe(false);
    expect(view.read(match, [{ type: 'base-hit', side: 'robots', damage: 1 }]).coreUnderAttack).toBe(true);
    match.tick = 200;
    expect(view.read(match, []).coreUnderAttack).toBe(false);
  });

  it('explains the damage bonus once, when a side is pushed far back', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' }, options);
    const match = createMatch();
    match.cornered.nature = 1.14;
    expect(view.read(match, []).sides.nature.cornered).toBe(1);
    match.cornered.nature = 1.28;
    expect(view.read(match, []).notice?.text).toContain('enemy is cornered');
    match.tick = 100;
    expect(view.read(match, []).notice?.text).toContain('enemy is cornered');
    match.tick = 200;
    expect(view.read(match, []).notice?.text ?? '').not.toContain('cornered');
  });

  it('explains a broken shield to each side, above the attack warning', () => {
    const broken = { type: 'shield-broken', side: 'robots', shieldsLeft: 2, blastRadius: 49, gold: 350 } as const;
    const hit = { type: 'base-hit', side: 'robots', damage: 1 } as const;
    const defender = new MatchView({ setup, localPlayerId: 'a' }, options);
    const attacker = new MatchView({ setup, localPlayerId: 'c' }, options);
    const match = createMatch();
    const own = defender.read(match, [hit, broken]);
    expect(own.notice).toMatchObject({ kind: 'loss', detail: expect.stringContaining('350 gold') });
    expect(own.coreUnderAttack).toBe(false);
    expect(attacker.read(match, [hit, broken]).notice).toMatchObject({ kind: 'gain', text: 'Enemy shield broken, 2 left' });
    match.tick = 99;
    expect(defender.read(match, []).notice?.kind).toBe('loss');
    match.tick = 100;
    expect(defender.read(match, []).notice).toBeNull();
  });

  it("puts the player's own shield first when both break at once, and leaves the last one to the end screen", () => {
    const broken = (side: 'robots' | 'nature', shieldsLeft: number) => ({ type: 'shield-broken', side, shieldsLeft, blastRadius: 49 }) as const;
    for (const events of [[broken('robots', 2), broken('nature', 1)], [broken('nature', 1), broken('robots', 2)]]) {
      expect(new MatchView({ setup, localPlayerId: 'a' }, options).read(createMatch(), events).notice?.kind).toBe('loss');
    }
    expect(new MatchView({ setup, localPlayerId: 'a' }, options).read(createMatch(), [broken('robots', 0)]).notice).toBeNull();
  });

  it('points out unspent gold briefly and at most three times, but not while the player may be saving up', () => {
    const view = new MatchView({ setup, localPlayerId: 'a' }, options);
    const match = createMatch();
    const building = { ownerId: 'a' } as BuildingState;
    match.tick = 120;
    view.read(match, [{ type: 'building-placed', building }]);
    match.tick = 620;
    match.players[0]!.gold = 150;
    expect(view.read(match, []).notice).toBeNull();

    match.players[0]!.gold = 210;
    const shownAt: number[] = [];
    let shown = false;
    for (; match.tick < 10_000; match.tick++) {
      const { notice } = view.read(match, []);
      if (notice && !shown) shownAt.push(match.tick);
      shown = notice !== null;
    }
    // 6 seconds on and 45 off, at 20 ticks a second.
    expect(shownAt).toEqual([620, 1640, 2660]);
  });
});

it('formats time', () => {
  expect(formatTime(522)).toBe('8:42');
  expect(formatTime(5)).toBe('0:05');
});
