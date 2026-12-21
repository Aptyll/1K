import type { SoundDef } from './sounds';

/** How many sounds may play at once, and how many of them one side's ordinary fighting may take. */
const MAX_VOICES = 26;
const MAX_FIGHT_VOICES_PER_SIDE = 7;
const MEMORY_SECONDS = 2;

export interface Request {
  /** Sounds that count as the same for `gap` and `most`. */
  id: string;
  side: string;
  /** In seconds. */
  length: number;
}

interface Voice extends Request {
  priority: number;
  endsAt: number;
  stop(): void;
}

/**
 * Decides which sounds a big fight gets to play. Keeps the two sides equally present, turns repeats
 * down, and always makes room for something more important.
 */
export class Voices {
  private voices: Voice[] = [];
  private readonly lastStart = new Map<string, number>();
  /** How often each sound was heard lately. */
  private readonly heard = new Map<string, number>();

  /** The volume to play it at, or null to leave it out. */
  request({ id, side }: Request, { priority, gap, most }: SoundDef, now: number): number | null {
    this.voices = this.voices.filter(({ endsAt }) => endsAt > now);
    if (now - (this.lastStart.get(id) ?? -Infinity) < gap) return null;
    const same = this.voices.filter((voice) => voice.id === id).length;
    if (same >= most) return null;
    const fight = priority === 1 ? this.voices.filter((voice) => voice.priority === 1) : [];
    if (fight.filter((voice) => voice.side === side).length >= MAX_FIGHT_VOICES_PER_SIDE) return null;
    if (this.voices.length >= MAX_VOICES) {
      const least = this.voices.reduce((a, b) => (b.priority < a.priority ? b : a));
      if (least.priority >= priority) return null;
      least.stop();
      this.voices.splice(this.voices.indexOf(least), 1);
    }
    // More of the same adds detail, not loudness, and what has been heard often steps back.
    const often = priority === 1 ? this.lately(id, now) : 0;
    return 1 / Math.sqrt(1 + same * 0.5 + fight.length * 0.12 + often * 0.25);
  }

  started(request: Request, { priority }: SoundDef, now: number, stop: () => void): void {
    this.heard.set(request.id, this.lately(request.id, now) + 1);
    this.lastStart.set(request.id, now);
    this.voices.push({ ...request, priority, endsAt: now + request.length, stop });
  }

  /** For a new match. */
  stopAll(): void {
    for (const voice of this.voices) voice.stop();
    this.voices = [];
    this.lastStart.clear();
    this.heard.clear();
  }

  /** Plays that count less the longer ago they were. */
  private lately(id: string, now: number): number {
    return (this.heard.get(id) ?? 0) * Math.exp(-(now - (this.lastStart.get(id) ?? now)) / MEMORY_SECONDS);
  }

  get count(): number {
    return this.voices.length;
  }
}
