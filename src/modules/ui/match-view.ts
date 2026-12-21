import { FIELD, TICKS_PER_SECOND } from '@contracts';
import type { MatchEvent, MatchSession, MatchState, PlayerState, Side } from '@contracts';

/** How far back income is measured, in seconds. */
const INCOME_WINDOW = 10;
/** How long after a hit the core still counts as under attack, in seconds. */
const ALERT_TIME = 4;

export interface Teammate {
  id: string;
  name: string;
  gold: number;
}

export interface SideView {
  /** Player names, in seat order. */
  names: string[];
  hp: number;
  maxHp: number;
  /** Shields left on the core, or null if the rules have none. */
  shields: number | null;
  /** Damage multiplier of a side that is pushed back. 1 is no bonus. */
  cornered: number;
}

/**
 * What the HUD shows, with nothing about how it looks. Facts that the rules do
 * not have yet are null, and the HUD leaves them out.
 */
export interface HudView {
  localSide: Side;
  sides: Record<Side, SideView>;
  /** Seconds left if the match has a time limit, or else seconds played. */
  clock: number;
  isCountdown: boolean;
  /** Seconds played. */
  played: number;
  /** The border between the two sides, in metres along the lane. */
  frontX: number;
  /** How far the next strip has been taken, in metres along the lane. Equals `frontX` when nobody is taking it. */
  pushX: number;
  /** Borders between strips of land, in metres along the lane. */
  stripEdges: readonly number[];
  /** Time to the next wave, from 0 (just sent) to 1 (about to go). */
  wave: number | null;
  gold: number;
  income: number;
  incomePer: 'second' | 'wave';
  teammates: Teammate[];
  coreUnderAttack: boolean;
  winner: Side | null;
}

/**
 * Halfway between the leading unit of each side. A side with no units is held
 * at its core. The rules do not track land yet: once they do, read it from there.
 */
export function findFront({ units }: Pick<MatchState, 'units'>): number {
  let robots: number = -FIELD.baseX;
  let nature: number = FIELD.baseX;
  for (const { side, x } of units) {
    if (side === 'robots') robots = Math.max(robots, x);
    else nature = Math.min(nature, x);
  }
  return Math.min(FIELD.baseX, Math.max(-FIELD.baseX, (robots + nature) / 2));
}

/** Measures income from how gold rises, because the rules do not state it yet. */
class IncomeMeter {
  private last: { tick: number; gold: number } | null = null;
  private gains: { tick: number; ticks: number; gold: number }[] = [];

  read(tick: number, gold: number): number {
    if (this.last && tick > this.last.tick) {
      const gained = gold - this.last.gold;
      // Gold that falls was spent, which hides what was earned, so that moment is left out.
      if (gained >= 0) this.gains.push({ tick, ticks: tick - this.last.tick, gold: gained });
    }
    if (tick !== this.last?.tick) this.last = { tick, gold };
    this.gains = this.gains.filter((gain) => gain.tick > tick - INCOME_WINDOW * TICKS_PER_SECOND);
    const ticks = this.gains.reduce((sum, gain) => sum + gain.ticks, 0);
    const earned = this.gains.reduce((sum, gain) => sum + gain.gold, 0);
    return ticks ? (earned / ticks) * TICKS_PER_SECOND : 0;
  }
}

/** Turns the match into what the HUD shows. Create a new one for each match. */
export class MatchView {
  private readonly income = new IncomeMeter();
  private readonly names: Record<Side, string[]> = { robots: [], nature: [] };
  private readonly nameOf = new Map<string, string>();
  private readonly localPlayerId: string;
  private lastHit = -Infinity;

  constructor({ setup, localPlayerId }: Pick<MatchSession, 'setup' | 'localPlayerId'>) {
    this.localPlayerId = localPlayerId;
    for (const { id, name, side } of setup.players) {
      this.names[side].push(name);
      this.nameOf.set(id, name);
    }
  }

  read(match: Readonly<MatchState>, events: readonly MatchEvent[]): HudView {
    const local = match.players.find(({ id }) => id === this.localPlayerId);
    const localSide = local?.side ?? 'robots';
    if (events.some((event) => event.type === 'base-hit' && event.side === localSide)) this.lastHit = match.tick;
    const isTeammate = ({ id, side }: PlayerState) => side === localSide && id !== this.localPlayerId;
    const played = Math.floor(match.tick / TICKS_PER_SECOND);
    const frontX = findFront(match);
    const sideView = (side: Side): SideView => ({
      names: this.names[side],
      ...match.bases[side],
      shields: null,
      cornered: 1,
    });
    return {
      localSide,
      sides: { robots: sideView('robots'), nature: sideView('nature') },
      clock: played,
      isCountdown: false,
      played,
      frontX,
      pushX: frontX,
      stripEdges: [],
      wave: null,
      gold: Math.floor(local?.gold ?? 0),
      income: local ? this.income.read(match.tick, local.gold) : 0,
      incomePer: 'second',
      teammates: match.players
        .filter(isTeammate)
        .map(({ id, gold }) => ({ id, name: this.nameOf.get(id) ?? id, gold: Math.floor(gold) })),
      coreUnderAttack: !match.winner && match.tick - this.lastHit < ALERT_TIME * TICKS_PER_SECOND,
      winner: match.winner,
    };
  }
}

/** 522 seconds is "8:42". */
export const formatTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
