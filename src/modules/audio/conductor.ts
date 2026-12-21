import { TICKS_PER_SECOND } from '@contracts';
import type { MatchState } from '@contracts';
import type { Instrument, Mood } from './score';
import { INSTRUMENTS, STEPS_PER_WAVE, notesAt } from './score';
import type { Mixer } from './mixer';

/** Notes are handed over this many seconds early, so that a slow frame does not make them late. */
const AHEAD = 0.25;
/** Beyond this, jump to the match's time. Below it, drift there unheard. */
const JUMP = 0.2;

/** The recorded pitch nearest to a note, and the speed that turns one into the other. */
export function nearestPitch(notes: readonly number[], pitch: number): { note: number; rate: number } {
  const note = notes.reduce((a, b) => (Math.abs(b - pitch) < Math.abs(a - pitch) ? b : a));
  return { note, rate: 2 ** ((pitch - note) / 12) };
}

type NoteSamples = (instrument: Instrument, note: number) => Float32Array<ArrayBuffer> | null;

/** Plays the score in time with the match, so that every wave leaves on a first beat. */
export class Conductor {
  /** When the current wave began, on the mixer's clock, and the next step to hand over. */
  private waveStart: number | null = null;
  private wave = 0;
  private step = 0;

  constructor(private readonly mixer: Mixer, private readonly samples: NoteSamples) {}

  reset(): void {
    this.waveStart = null;
  }

  update({ tick, beat, winner }: Readonly<Pick<MatchState, 'tick' | 'beat' | 'winner'>>, mood: Mood): void {
    if (winner) return this.reset();
    const { now } = this.mixer;
    const length = beat.everyTicks / TICKS_PER_SECOND;
    const wave = Math.round(beat.nextTick / beat.everyTicks) - 1;
    const start = now - (beat.everyTicks - (beat.nextTick - tick)) / TICKS_PER_SECOND;

    // Our own estimate of the same moment, which may already have moved on to the next wave.
    const expected = this.waveStart === null ? Infinity : this.waveStart + (wave - this.wave) * length;
    const error = start - expected;
    if (Math.abs(error) > JUMP) {
      this.wave = wave;
      this.waveStart = start;
      this.step = Math.max(0, Math.ceil(((now - start) / length) * STEPS_PER_WAVE));
    } else {
      // Ticks and frames never quite line up, so follow slowly and stay steady.
      this.waveStart! += error * 0.02;
    }

    const stepLength = length / STEPS_PER_WAVE;
    for (;;) {
      if (this.step >= STEPS_PER_WAVE) {
        this.step = 0;
        this.wave++;
        this.waveStart! += length;
      }
      const at = this.waveStart! + this.step * stepLength;
      if (at > now + AHEAD) return;
      if (at >= now - 0.02) this.playStep(Math.max(at, now), mood);
      this.step++;
    }
  }

  /** The first beat of a wave if it is about now, or else now. */
  firstBeatNear(now: number): number {
    return this.waveStart !== null && Math.abs(this.waveStart - now) < 0.12 ? Math.max(now, this.waveStart) : now;
  }

  private playStep(at: number, mood: Mood): void {
    for (const { instrument, pitch, gain, pan } of notesAt(Math.max(0, this.wave), this.step, mood)) {
      const { level, echo, notes } = INSTRUMENTS[instrument];
      const { note, rate } = nearestPitch(notes, pitch);
      const samples = this.samples(instrument, note);
      if (samples) this.mixer.play(samples, { bus: 'music', level, gain, pan, echo, rate, at });
    }
  }
}
