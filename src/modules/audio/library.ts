import { INSTRUMENTS } from './score';
import type { Instrument } from './score';
import { SOUNDS } from './sounds';
import type { SoundId } from './sounds';
import { createRandom, renderInSteps } from './synth';
import type { Layer, Random } from './synth';

type Samples = Float32Array<ArrayBuffer>;

/** Work at least this long at a time, and longer only while the browser is idle, so that the game keeps its frame rate. */
const SLICE_MS = 4;

/** Every sound and every note, made once each while the page has time to spare. */
export class Library {
  private readonly made = new Map<string, Samples>();
  private readonly work = this.makeEverything();

  /** Null until it is ready. */
  get(name: SoundId | Instrument, take: number): Samples | null {
    return this.made.get(`${name}/${take}`) ?? null;
  }

  /** Makes a little more. Returns false when all are ready. */
  makeSome(): boolean {
    return !this.work.next().done;
  }

  async makeAll(): Promise<void> {
    for (;;) {
      const spare = await idle();
      const stopAt = performance.now() + Math.max(SLICE_MS, spare - 2);
      while (performance.now() < stopAt) if (!this.makeSome()) return;
    }
  }

  private *makeEverything(): Generator<void> {
    const ids = Object.keys(SOUNDS) as SoundId[];
    const isButton = (id: SoundId) => id.startsWith('ui-');
    // In the order a player first hears them: buttons, the music, one of each sound, then the other takes.
    for (const id of ids.filter(isButton)) yield* this.makeTake(id, 0);
    for (const [name, { notes, make, drive }] of Object.entries(INSTRUMENTS)) {
      for (const note of notes) yield* this.makeOne(`${name}/${note}`, () => make(note), drive);
    }
    const mostTakes = Math.max(...ids.map((id) => SOUNDS[id].takes));
    for (let take = 0; take < mostTakes; take++) {
      for (const id of ids) if (take < SOUNDS[id].takes && !this.get(id, take)) yield* this.makeTake(id, take);
    }
  }

  private makeTake(id: SoundId, take: number): Generator<void> {
    return this.makeOne(`${id}/${take}`, SOUNDS[id].make, SOUNDS[id].drive);
  }

  private *makeOne(key: string, make: (random: Random) => Layer[], drive?: number): Generator<void> {
    const random = createRandom(hash(key));
    this.made.set(key, yield* renderInSteps(make(random), random, drive));
  }
}

const hash = (text: string): number => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

/** Resolves to the milliseconds to spare. Safari has no requestIdleCallback. The timeout keeps a busy page from putting it off for ever. */
const idle = (): Promise<number> =>
  new Promise((resolve) => {
    if ('requestIdleCallback' in globalThis) requestIdleCallback((deadline) => resolve(deadline.timeRemaining()), { timeout: 100 });
    else setTimeout(() => resolve(0), 20);
  });
