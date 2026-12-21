import { LAND, TICKS_PER_SECOND } from '@contracts';
import type { BuildOption, MatchEvent, MatchState, Role, Side } from '@contracts';

/** A longer gap means that ticks went by unseen, as after rejoining, so any count would be wrong. */
const UNSEEN = TICKS_PER_SECOND;
/** A blow this long before a death, in seconds, no longer explains it. */
const BLOW_COUNTS = 2;
/** Leftover gold is worth a word from this share of all the player had, and this many of the dearest building. */
const UNSPENT = { share: 0.2, buildings: 2 };
/** So much more gold on one side decides a match on its own: this many times as much, and at least this much more. */
const RICHER = { times: 1.25, by: 300 };
/** A match that ends sooner, in seconds, was given up before there was anything to tell. */
const TOO_SHORT = 120;

const PLURAL: Record<Role, string> = { tank: 'tanks', runner: 'runners', shooter: 'shooters', giant: 'giants', harvester: 'harvesters' };
const enemyOf = (side: Side): Side => (side === 'robots' ? 'nature' : 'robots');
const number = new Intl.NumberFormat('en-US');

export interface SideFacts {
  goldSpent: number;
  goldLeft: number;
  unitsLost: number;
}

/** Why the match went as it did, for the end screen. */
export interface Story {
  /** The likeliest reason in a sentence or two, or null if nothing stands out. */
  reason: string | null;
  facts: Record<Side, SideFacts>;
  /** Each time the border moved: when, from 0 to 1 of the match, and the share of the land that robots then held. */
  border: { at: number; robots: number }[];
  /** `clock` is what the clock showed, in seconds. */
  shields: { side: Side; at: number; clock: number }[];
}

type Option = Pick<BuildOption, 'building' | 'side' | 'role' | 'cost' | 'spawns' | 'count' | 'losesTo'>;

/** Keeps count during a match. Create a new one for each match. */
export class MatchStory {
  private readonly options: readonly Option[];
  private readonly localPlayerId: string;
  private lastTick = 0;
  private complete = true;
  private readonly spentBy = new Map<string, number>();
  private readonly lost = { robots: new Map<Role, number>(), nature: new Map<Role, number>() };
  /** Units lost to each kind of enemy unit, as 'victim killer'. */
  private readonly lostTo = { robots: new Map<string, number>(), nature: new Map<string, number>() };
  private readonly lastBlow = new Map<number, { by: Role; tick: number }>();
  private readonly borders: { tick: number; border: number }[] = [];
  private readonly shields: { side: Side; tick: number }[] = [];

  constructor(options: readonly Option[], localPlayerId: string) {
    this.options = options;
    this.localPlayerId = localPlayerId;
  }

  read({ tick, land }: Pick<MatchState, 'tick' | 'land'>, events: readonly MatchEvent[]): void {
    if (tick - this.lastTick > UNSEEN) this.complete = false;
    this.lastTick = tick;
    if (this.borders.at(-1)?.border !== land.border) this.borders.push({ tick, border: land.border });
    // A breaking shield also kills units, right after its event. No enemy unit gets the credit.
    let blast: Side | null = null;
    for (const event of events) {
      if (event.type === 'building-placed' || event.type === 'building-upgraded') {
        const { type, ownerId } = event.building;
        const cost = this.options.find(({ building }) => building === type)?.cost ?? 0;
        this.spentBy.set(ownerId, (this.spentBy.get(ownerId) ?? 0) + cost);
      } else if (event.type === 'shield-broken') {
        this.shields.push({ side: event.side, tick });
        blast = enemyOf(event.side);
      } else if (event.type === 'unit-attacked') {
        blast = null;
        const by = this.options.find(({ spawns }) => spawns === event.unitType)?.role;
        if (by && event.targetId !== null) this.lastBlow.set(event.targetId, { by, tick });
      } else if (event.type === 'unit-died') {
        const { id, side, role } = event.unit;
        add(this.lost[side], role);
        const blow = this.lastBlow.get(id);
        this.lastBlow.delete(id);
        if (blow && blast !== side && tick - blow.tick <= BLOW_COUNTS * TICKS_PER_SECOND) add(this.lostTo[side], `${role} ${blow.by}`);
      }
    }
  }

  /** Null if part of the match went by unseen, or if there was hardly a match. */
  tell({ tick, endsAtTick, winner, players }: Pick<MatchState, 'tick' | 'endsAtTick' | 'winner' | 'players'>): Story | null {
    if (!this.complete || tick < TOO_SHORT * TICKS_PER_SECOND) return null;
    const facts = (side: Side): SideFacts => {
      const team = players.filter((player) => player.side === side);
      return {
        goldSpent: team.reduce((sum, { id }) => sum + (this.spentBy.get(id) ?? 0), 0),
        goldLeft: Math.floor(team.reduce((sum, { gold }) => sum + gold, 0)),
        unitsLost: [...this.lost[side].values()].reduce((sum, count) => sum + count, 0),
      };
    };
    const both = { robots: facts('robots'), nature: facts('nature') };
    const local = players.find(({ id }) => id === this.localPlayerId);
    return {
      reason: local && winner && winner !== 'draw' ? this.reason(local, winner, both) : null,
      facts: both,
      border: this.borders.map((moved) => ({ at: moved.tick / tick, robots: moved.border / LAND.strips })),
      shields: this.shields.map((broken) => ({
        side: broken.side,
        at: broken.tick / tick,
        clock: Math.max(0, Math.ceil((endsAtTick - broken.tick) / TICKS_PER_SECOND)),
      })),
    };
  }

  /** What the player can change comes first. */
  private reason({ id, side, gold }: { id: string; side: Side; gold: number }, winner: Side, facts: Story['facts']): string | null {
    const enemy = enemyOf(side);
    if (winner === side) {
      const beaten = this.beaten(enemy);
      if (beaten) return `Your ${PLURAL[beaten.by]} took down most of their ${PLURAL[beaten.role]}`;
      return isRicher(facts[side], facts[enemy]) ? 'You put more gold into your army than they did' : null;
    }
    const spent = this.spentBy.get(id) ?? 0;
    const dearest = Math.max(...this.options.map(({ cost }) => cost));
    if (gold >= dearest * UNSPENT.buildings && gold >= (gold + spent) * UNSPENT.share) {
      return `You had ${number.format(Math.floor(gold))} gold unspent. Upgraded buildings send more units`;
    }
    if (isRicher(facts[enemy], facts[side])) {
      return `They spent ${number.format(facts[enemy].goldSpent - facts[side].goldSpent)} more gold than you. Harvesters pay every wave`;
    }
    const beaten = this.beaten(side);
    if (!beaten) return null;
    const answer = this.options.find((option) => option.side === enemy && option.role === beaten.by)?.losesTo;
    return `Their ${PLURAL[beaten.by]} took down most of your ${PLURAL[beaten.role]}${answer ? `. Your ${PLURAL[answer]} beat ${PLURAL[beaten.by]}` : ''}`;
  }

  /** The kind of unit that cost this side the most gold's worth, if one kind of enemy took down over half of it. */
  private beaten(side: Side): { role: Role; by: Role } | null {
    const worth = ([role, count]: [Role, number]): number => {
      const option = this.options.find((other) => other.side === side && other.role === role);
      return option ? (count * option.cost) / Math.max(1, option.count) : 0;
    };
    const most = [...this.lost[side]].sort((a, b) => worth(b) - worth(a))[0];
    if (!most) return null;
    const [role, count] = most;
    for (const [pair, killed] of this.lostTo[side]) {
      const [victim, by] = pair.split(' ') as [Role, Role];
      if (victim === role && killed > count / 2) return { role, by };
    }
    return null;
  }
}

const isRicher = (one: SideFacts, other: SideFacts): boolean =>
  one.goldSpent > other.goldSpent * RICHER.times && one.goldSpent - other.goldSpent >= RICHER.by;

function add<Key>(counts: Map<Key, number>, key: Key): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
