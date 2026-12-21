import type { BuildingState, MatchEvent, MatchState, Role, Side, UnitState } from '@contracts';
import { describe, expect, it } from 'vitest';
import { MatchStory } from './match-story';

const COUNTER: Partial<Record<Role, Role>> = { runner: 'shooter', giant: 'runner', tank: 'giant', shooter: 'tank' };
const options = (['robots', 'nature'] as const).flatMap((side) =>
  (['tank', 'runner', 'shooter', 'giant'] as const).map((role) => ({
    building: `${side}-${role}-home`, side, role, cost: role === 'giant' ? 190 : 70, spawns: `${side}-${role}`, count: 1, losesTo: COUNTER[role]!,
  })),
);

/** 'a' is the local player on the robots' side, against 'b'. */
class Match {
  readonly story = new MatchStory(options, 'a');
  readonly state = {
    tick: 0, endsAtTick: 14_400, winner: null, land: { border: 7, capture: 0 },
    players: (['robots', 'nature'] as const).map((side, i) => ({ id: 'ab'[i]!, side, gold: 100, income: 0, surrendered: false })),
  } as Pick<MatchState, 'tick' | 'endsAtTick' | 'winner' | 'land' | 'players'>;
  private unitId = 0;

  constructor() {
    this.story.read(this.state, []);
  }

  play(events: MatchEvent[] = [], ticks = 10): void {
    this.state.tick += ticks;
    this.story.read(this.state, events);
  }
  build(side: Side, role: Role, times = 1): void {
    const building = { type: `${side}-${role}-home`, side, ownerId: side === 'robots' ? 'a' : 'b' } as BuildingState;
    this.play(Array.from({ length: times }, () => ({ type: 'building-placed', building }) as const));
  }
  /** One unit falls to a blow of an enemy unit, or to nothing in particular. */
  fall(side: Side, role: Role, by?: Role): MatchEvent[] {
    const id = this.unitId++;
    const enemy = side === 'robots' ? 'nature' : 'robots';
    const blow = { type: 'unit-attacked', unitId: 999, unitType: `${enemy}-${by}`, targetId: id } as MatchEvent;
    return [...(by ? [blow] : []), { type: 'unit-died', unit: { id, side, role } as UnitState }];
  }
  /** By default after a match that was long enough to have a reason. */
  end(winner: Side, seconds = 180) {
    this.wait(seconds);
    this.state.winner = winner;
    return this.story.tell(this.state);
  }
  /** Plays on until this many seconds into the match. */
  wait(seconds: number): void {
    while (this.state.tick < seconds * 20) this.play();
  }
}

describe('MatchStory', () => {
  it('counts gold and units for both sides', () => {
    const match = new Match();
    match.build('robots', 'tank', 2);
    match.build('nature', 'giant');
    match.play([...match.fall('nature', 'giant', 'runner'), ...match.fall('nature', 'giant')]);
    expect(match.end('robots')!.facts).toEqual({
      robots: { goldSpent: 140, goldLeft: 100, unitsLost: 0 },
      nature: { goldSpent: 190, goldLeft: 100, unitsLost: 2 },
    });
  });

  it('keeps when the border moved and when shields broke, by the clock on screen', () => {
    const match = new Match();
    match.wait(100);
    match.state.land.border = 5;
    match.play([{ type: 'shield-broken', side: 'robots', shieldsLeft: 2, blastRadius: 49 }], 0);
    match.wait(200);
    const { border, shields } = match.end('nature')!;
    expect(border).toEqual([{ at: 0, robots: 0.5 }, { at: 0.5, robots: 5 / 14 }]);
    expect(shields).toEqual([{ side: 'robots', at: 0.5, clock: 620 }]);
  });

  it('names unspent gold first after a defeat', () => {
    const match = new Match();
    match.build('robots', 'tank', 10);
    match.build('nature', 'tank', 30);
    match.state.players[0]!.gold = 2650;
    expect(match.end('nature')!.reason).toContain('You had 2,650 gold unspent');
  });

  it('then names a richer enemy', () => {
    const match = new Match();
    match.build('robots', 'tank', 10);
    match.build('nature', 'tank', 30);
    expect(match.end('nature')!.reason).toContain('They spent 1,400 more gold');
  });

  it('tells nothing after a match given up early, and gives no reason for a small difference in gold', () => {
    const short = new Match();
    short.build('nature', 'tank', 30);
    expect(short.end('nature', 5)).toBeNull();
    const close = new Match();
    close.build('robots', 'tank');
    close.build('nature', 'tank', 3);
    expect(close.end('nature')!.reason).toBeNull();
  });

  it('then names the enemy unit that did it, and what beats that', () => {
    const match = new Match();
    match.play([...match.fall('robots', 'shooter', 'tank'), ...match.fall('robots', 'shooter', 'tank'), ...match.fall('robots', 'shooter', 'giant')]);
    expect(match.end('nature')!.reason).toBe('Their tanks took down most of your shooters. Your giants beat tanks');
  });

  it('says nothing when nothing stands out', () => {
    const match = new Match();
    match.play([...match.fall('robots', 'shooter', 'tank'), ...match.fall('robots', 'shooter', 'giant')]);
    expect(match.end('nature')!.reason).toBeNull();
  });

  it('praises the winner for what worked', () => {
    const match = new Match();
    match.play(match.fall('nature', 'giant', 'runner'));
    expect(match.end('robots')!.reason).toBe('Your runners took down most of their giants');
  });

  it('gives no unit the credit for a breaking shield, or for a blow long ago', () => {
    const match = new Match();
    const [blow, death] = match.fall('robots', 'tank', 'giant');
    match.play([blow!, { type: 'shield-broken', side: 'nature', shieldsLeft: 2, blastRadius: 49 }, death!]);
    const [early, late] = match.fall('robots', 'tank', 'giant');
    match.play([early!]);
    for (let i = 0; i < 5; i++) match.play();
    match.play([late!]);
    const { facts, reason } = match.end('nature')!;
    expect(facts.robots.unitsLost).toBe(2);
    expect(reason).toBeNull();
  });

  it('tells nothing if part of the match went by unseen', () => {
    const match = new Match();
    match.play([], 400);
    expect(match.end('robots')).toBeNull();
  });
});
