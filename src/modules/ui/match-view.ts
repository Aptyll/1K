import { LAND, TICKS_PER_SECOND, borderX } from '@contracts';
import type { MatchEvent, MatchSession, MatchState, PlayerState, Side } from '@contracts';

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
  winner: Side | 'draw' | null;
}

const STRIP_EDGES = Array.from({ length: LAND.strips + 1 }, (_, i) => borderX(i));

/** Turns the match into what the HUD shows. Create a new one for each match. */
export class MatchView {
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
    const { land, beat } = match;
    const frontX = borderX(land.border);
    const sideView = (side: Side): SideView => ({
      names: this.names[side],
      ...match.bases[side],
      cornered: match.cornered[side],
    });
    return {
      localSide,
      sides: { robots: sideView('robots'), nature: sideView('nature') },
      clock: Math.max(0, Math.ceil((match.endsAtTick - match.tick) / TICKS_PER_SECOND)),
      isCountdown: true,
      played,
      frontX,
      pushX: frontX + land.capture * LAND.stripWidth,
      stripEdges: STRIP_EDGES,
      wave: 1 - (beat.nextTick - match.tick) / beat.everyTicks,
      gold: Math.floor(local?.gold ?? 0),
      income: local?.income ?? 0,
      incomePer: 'wave',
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
