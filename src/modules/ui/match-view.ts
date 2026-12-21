import { LAND, TICKS_PER_SECOND, borderX } from '@contracts';
import type { BuildOption, Difficulty, MatchEvent, MatchSession, MatchState, PlayerState, Side } from '@contracts';
import { MatchStory } from './match-story';
import type { Story } from './match-story';

/** How long after a hit the core still counts as under attack, in seconds. */
const ALERT_TIME = 4;
/** A damage bonus below this is left out, because the border moves back and forth all the time. */
const CORNERED_FROM = 1.2;
/** How long the damage bonus is explained when it first appears, in seconds. */
const EXPLAIN_TIME = 7;
/** Waves without building before the player gets a hint. */
const IDLE_WAVES = 2;
/** The hint about unspent gold: how long it shows, the pause after it, in seconds, and how often in one match. */
const GOLD_HINT = { shows: 6, pause: 45, times: 3 };
/** How long a broken shield is explained, in seconds. */
const SHIELD_TIME = 5;

type ShieldBroken = Extract<MatchEvent, { type: 'shield-broken' }>;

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
  /** Damage multiplier of a side that is pushed far back, or else 1. */
  cornered: number;
}

/** Under the scoreboard. */
export interface Notice {
  /** A `loss` or `gain` is a turning point of the match, and shows larger. */
  kind: 'danger' | 'hint' | 'loss' | 'gain';
  text: string;
  /** A second, smaller line. */
  detail?: string;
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
  notice: Notice | null;
  winner: Side | 'draw' | null;
  /** Once the match is over. Null too if it was very short, or if part of it went by unseen. */
  story: Story | null;
  /** The next harder computer, to offer after a win. Null if there is none, or if other people play too. */
  harder: Difficulty | null;
}

const LEVELS: readonly Difficulty[] = ['easy', 'normal', 'hard', 'expert'];

/** One step above the weakest computer opponent. A level that is not set means normal. */
function harderThan({ players }: MatchSession['setup'], localPlayerId: string): Difficulty | null {
  const side = players.find(({ id }) => id === localPlayerId)?.side;
  if (players.filter(({ control }) => control === 'human').length !== 1) return null;
  const enemies = players.filter((player) => player.side !== side);
  const weakest = Math.min(...enemies.map(({ difficulty = 'normal' }) => LEVELS.indexOf(difficulty)));
  return LEVELS[weakest + 1] ?? null;
}

const STRIP_EDGES = Array.from({ length: LAND.strips + 1 }, (_, i) => borderX(i));

/** Turns the match into what the HUD shows. Create a new one for each match. */
export class MatchView {
  private readonly names: Record<Side, string[]> = { robots: [], nature: [] };
  private readonly nameOf = new Map<string, string>();
  private readonly localPlayerId: string;
  private readonly wantsHints: boolean;
  private readonly harder: Difficulty | null;
  private readonly story: MatchStory;
  private told: Story | null = null;
  /** The price of the dearest building. With less gold than this, the player may be saving up. */
  private readonly dearest: number;
  private lastHit = -Infinity;
  private lastBuilt = 0;
  private goldHintAt = -Infinity;
  private goldHints = 0;
  private shieldNotice: { notice: Notice; until: number } | null = null;
  private readonly corneredSince: Partial<Record<Side, number>> = {};

  constructor(
    { setup, localPlayerId }: Pick<MatchSession, 'setup' | 'localPlayerId'>,
    buildOptions: readonly BuildOption[],
  ) {
    this.localPlayerId = localPlayerId;
    this.story = new MatchStory(buildOptions, localPlayerId);
    this.harder = harderThan(setup, localPlayerId);
    this.dearest = Math.max(...buildOptions.map(({ cost }) => cost));
    this.wantsHints = setup.players.some(({ id, control }) => id === localPlayerId && control === 'human');
    for (const { id, name, side } of setup.players) {
      this.names[side].push(name);
      this.nameOf.set(id, name);
    }
  }

  read(match: Readonly<MatchState>, events: readonly MatchEvent[]): HudView {
    this.story.read(match, events);
    const local = match.players.find(({ id }) => id === this.localPlayerId);
    const localSide = local?.side ?? 'robots';
    for (const event of events) {
      if (event.type === 'base-hit' && event.side === localSide) this.lastHit = match.tick;
      if (event.type === 'shield-broken' && event.shieldsLeft > 0) this.shieldBroke(event, localSide, match.tick);
      const built = event.type === 'building-placed' || event.type === 'building-upgraded';
      if (built && event.building.ownerId === this.localPlayerId) this.lastBuilt = match.tick;
    }
    const cornered = (side: Side): number => (match.cornered[side] >= CORNERED_FROM ? match.cornered[side] : 1);
    for (const side of ['robots', 'nature'] as const) {
      if (cornered(side) > 1) this.corneredSince[side] ??= match.tick;
    }
    const coreUnderAttack = !match.winner && match.tick - this.lastHit < ALERT_TIME * TICKS_PER_SECOND;
    const isTeammate = ({ id, side }: PlayerState) => side === localSide && id !== this.localPlayerId;
    const { land, beat } = match;
    const frontX = borderX(land.border);
    const sideView = (side: Side): SideView => ({
      names: this.names[side],
      ...match.bases[side],
      cornered: cornered(side),
    });
    return {
      localSide,
      sides: { robots: sideView('robots'), nature: sideView('nature') },
      clock: Math.max(0, Math.ceil((match.endsAtTick - match.tick) / TICKS_PER_SECOND)),
      isCountdown: true,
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
      coreUnderAttack,
      notice: this.notice(match, localSide, coreUnderAttack, local?.gold ?? 0),
      winner: match.winner,
      story: match.winner && (this.told ??= this.story.tell(match)),
      harder: this.harder,
    };
  }

  /** The attackers vanish and the border jumps, so say why. */
  private shieldBroke({ side, shieldsLeft, gold }: ShieldBroken, localSide: Side, tick: number): void {
    const own = side === localSide;
    // If both break at once, the player's own matters more.
    if (!own && this.shieldNotice?.notice.kind === 'loss' && this.shieldNotice.until === tick + SHIELD_TIME * TICKS_PER_SECOND) return;
    const notice: Notice = own
      ? {
          kind: 'loss',
          text: `Your shield broke, ${shieldsLeft} left`,
          detail: `Its blast cleared the attackers near your core.${gold ? ` You get ${gold} gold to rebuild` : ' Rebuild now'}`,
        }
      : {
          kind: 'gain',
          text: `Enemy shield broken, ${shieldsLeft} left`,
          detail: 'You keep the land outside its blast. Push again',
        };
    this.shieldNotice = { notice, until: tick + SHIELD_TIME * TICKS_PER_SECOND };
    // The new shield is safe at first, so the old warning is over.
    if (own) this.lastHit = -Infinity;
  }

  private notice(match: Readonly<MatchState>, localSide: Side, coreUnderAttack: boolean, gold: number): Notice | null {
    if (match.winner) return null;
    if (this.shieldNotice && match.tick < this.shieldNotice.until) return this.shieldNotice.notice;
    if (coreUnderAttack) return { kind: 'danger', text: 'Your core is under attack' };
    return this.hint(match, localSide, gold);
  }

  private hint({ tick, beat }: Readonly<MatchState>, localSide: Side, gold: number): Notice | null {
    if (!this.wantsHints) return null;
    const explains = (side: Side) => tick - (this.corneredSince[side] ?? -Infinity) < EXPLAIN_TIME * TICKS_PER_SECOND;
    const enemySide = localSide === 'robots' ? 'nature' : 'robots';
    if (explains(localSide)) return { kind: 'hint', text: 'You are cornered, so your units hit harder' };
    if (explains(enemySide)) return { kind: 'hint', text: 'The enemy is cornered, so their units hit harder' };

    const idle = tick - this.lastBuilt >= IDLE_WAVES * beat.everyTicks && gold >= this.dearest;
    if (!idle) return null;
    const { shows, pause, times } = GOLD_HINT;
    if (tick - this.goldHintAt >= (shows + pause) * TICKS_PER_SECOND && this.goldHints < times) {
      this.goldHintAt = tick;
      this.goldHints++;
    }
    if (tick - this.goldHintAt >= shows * TICKS_PER_SECOND) return null;
    return { kind: 'hint', text: `You have ${Math.floor(gold)} gold to spend. Build or upgrade` };
  }
}

/** 522 seconds is "8:42". */
export const formatTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
