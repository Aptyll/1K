import type { Layer } from './synth';
import { struck } from './synth';

/**
 * The music, as notes and not as recordings. One wave of the match is four bars, so that every wave
 * leaves on a first beat. The piece is in D minor, with two sets of chords and three patterns that
 * take turns, and it gains and loses instruments as the fight does.
 */
export const BARS_PER_WAVE = 4;
export const STEPS_PER_BAR = 16;
export const STEPS_PER_WAVE = BARS_PER_WAVE * STEPS_PER_BAR;

export type Instrument = 'pad' | 'glass' | 'wood' | 'bass' | 'horn' | 'drum' | 'low-drum' | 'shaker' | 'tick';

export interface Note {
  instrument: Instrument;
  /** Half steps above the instrument's own D. */
  pitch: number;
  gain: number;
  /** -1 left to 1 right. */
  pan: number;
}

export interface Mood {
  /** 0 is calm and 1 is the height of a battle. */
  heat: number;
  /** Share of the land that robots hold, 0 to 1. Decides whether glass or wood plays the tune. */
  robotShare: number;
}

/** Half steps above D. The first is the bass note. */
const CHORDS: readonly (readonly (readonly number[])[])[] = [
  [[0, 3, 7, 14], [3, 7, 10, 14], [5, 9, 12, 14], [7, 10, 14, 17]],
  [[-4, 3, 7, 12], [-2, 5, 7, 14], [0, 3, 7, 14], [-5, 2, 7, 12]],
];
/** Which chords each wave uses. */
const FORM = [0, 0, 1, 0, 1, 1] as const;

/** Which chord note falls on each half beat, -1 for none. The busy ones join as the fight grows. */
const TUNES: readonly (readonly number[])[] = [
  [0, -1, 2, 1, -1, 3, -1, 2],
  [0, 2, -1, 3, -1, 1, 2, -1],
  [-1, 1, 3, -1, 2, -1, 0, 1],
];
/** A slow line over the second set of chords, one entry per half bar. */
const HORN_LINE = [7, -1, 10, 12, 14, -1, 12, 7] as const;

const seeded = (n: number): number => {
  const x = Math.imul(n ^ (n >>> 13), 0x5bd1e995);
  return ((x ^ (x >>> 15)) >>> 0) / 2 ** 32;
};

/** Everything that starts on one sixteenth of a bar. */
export function notesAt(wave: number, step: number, { heat, robotShare }: Mood): Note[] {
  const notes: Note[] = [];
  const add = (instrument: Instrument, pitch: number, gain: number, pan = 0) => notes.push({ instrument, pitch, gain, pan });
  /** 0 below `from`, 1 above `to`. Instruments fade in and do not switch on. */
  const above = (from: number, to: number) => Math.min(1, Math.max(0, (heat - from) / (to - from)));

  const bar = Math.floor(step / STEPS_PER_BAR);
  const inBar = step % STEPS_PER_BAR;
  const section = FORM[wave % FORM.length]!;
  const chord = CHORDS[section]![bar]!;

  if (inBar === 0) chord.slice(1).forEach((pitch, i) => add('pad', pitch, 0.8, (i - 1) * 0.5));

  if (inBar % 2 === 0) {
    const note = TUNES[(wave + bar) % TUNES.length]![inBar / 2]!;
    const fast = above(0.5, 0.8);
    const id = wave * STEPS_PER_WAVE + step;
    const instrument = seeded(id) < robotShare ? 'glass' : 'wood';
    const pan = instrument === 'glass' ? -0.35 : 0.35;
    if (note >= 0) add(instrument, chord[note]! + 12, 0.55 + 0.35 * seeded(id + 7919), pan);
    else if (fast) add(instrument, chord[(inBar / 2) % 4]! + 12, 0.45 * fast, pan);
  }

  const bass = above(0.12, 0.35);
  if (bass && [0, 6, 10].includes(inBar)) add('bass', chord[0]!, bass * (inBar ? 0.7 : 1));
  if (above(0.6, 0.85) && [3, 8, 13].includes(inBar)) add('bass', chord[0]!, 0.6 * above(0.6, 0.85));

  const drums = above(0.3, 0.55);
  // The first beat of a wave belongs to the wave's own drum.
  if (drums && inBar % 8 === 0 && step > 0) add('drum', 0, drums * 0.9);
  if (above(0.7, 0.9) && [6, 11, 14].includes(inBar)) add('drum', 0, 0.6 * above(0.7, 0.9));
  if (above(0.4, 0.65) && inBar % 4 === 2) add('shaker', 0, 0.8 * above(0.4, 0.65), 0.25);
  if (above(0.65, 0.9) && inBar % 2 === 1) add('shaker', 0, 0.35 * above(0.65, 0.9), 0.25);

  if (section === 1 && inBar % 8 === 0) {
    const pitch = HORN_LINE[step / 8]!;
    if (pitch >= 0 && above(0.45, 0.7)) add('horn', pitch, 0.8 * above(0.45, 0.7), -0.1);
  }

  // The end of the last bar leads into the next wave, also when all is calm.
  const lead = [56, 60, 62].indexOf(step);
  if (lead >= 0) add('tick', lead * 3, 0.5 + lead * 0.2);
  if (above(0.4, 0.7) && [54, 57, 60, 62, 63].includes(step)) add('low-drum', step - 60, (0.5 + (step - 54) * 0.05) * above(0.4, 0.7));
  return notes;
}

/** Levels are in decibels against a common loudness. `notes` are the pitches it is recorded at. */
export const INSTRUMENTS: Record<Instrument, { level: number; echo: number; notes: readonly number[]; drive?: number; make(pitch: number): Layer[] }> = {
  // Three long, overlapping notes hold a chord for a bar. The slow start and end hide the joins.
  pad: {
    level: -20, echo: 0.6, notes: [0, 7, 14],
    make: (pitch) => [0.997, 1.003].flatMap((detune): Layer[] => [
      { freq: 146.83 * detune * 2 ** (pitch / 12), attack: 1, hold: 1.6, decay: 3, wave: 'triangle', fm: { ratio: 1, index: 0.5, decay: 5 } },
      { freq: 293.66 * detune * 2 ** (pitch / 12), attack: 1.3, hold: 1, decay: 2.4, gain: 0.18 },
    ]),
  },
  glass: {
    level: -18, echo: 0.45, notes: [12, 19, 26],
    make: (pitch) => {
      const freq = 146.83 * 2 ** (pitch / 12);
      return [
        { freq, decay: 0.9, attack: 0.003, fm: { ratio: 3.01, index: 0.9, decay: 0.25 } },
        { freq: freq * 2.005, decay: 0.4, gain: 0.25 },
      ];
    },
  },
  wood: {
    level: -17, echo: 0.35, notes: [12, 19, 26],
    make: (pitch) => [
      ...struck(146.83 * 2 ** (pitch / 12), [1, 3.93, 9.2], { attack: 0.003, decay: 0.7 }),
      { noise: 1400, pass: 'band', decay: 0.02, gain: 0.25 },
    ],
  },
  bass: {
    level: -16, echo: 0, notes: [0, 5], drive: 1.5,
    make: (pitch) => [
      { freq: 73.42 * 2 ** (pitch / 12), attack: 0.008, hold: 0.06, decay: 0.5, wave: 'triangle', fm: { ratio: 1, index: 1.2, decay: 0.3 } },
    ],
  },
  horn: {
    level: -18, echo: 0.5, notes: [7, 13],
    make: (pitch) => {
      const freq = 293.66 * 2 ** (pitch / 12);
      return [
        { freq, attack: 0.09, hold: 0.5, decay: 1.1, wave: 'triangle', fm: { ratio: 1, index: 0.8, decay: 2 } },
        { freq: freq * 1.004, attack: 0.14, hold: 0.4, decay: 1, gain: 0.5, wave: 'triangle' },
      ];
    },
  },
  drum: {
    level: -15, echo: 0.1, notes: [0], drive: 1.3,
    make: () => [{ freq: 125, to: 52, glide: 0.05, decay: 0.3 }, { noise: [1800, 500], pass: 'low', decay: 0.07, gain: 0.7 }],
  },
  'low-drum': {
    level: -17, echo: 0.2, notes: [0],
    make: () => [{ freq: 165, to: 98, glide: 0.06, decay: 0.32 }, { noise: [1200, 500], pass: 'band', decay: 0.06, gain: 0.35 }],
  },
  shaker: {
    level: -26, echo: 0.05, notes: [0],
    make: () => [{ noise: [5200, 6800], pass: 'band', q: 0.9, attack: 0.018, decay: 0.07 }],
  },
  tick: {
    level: -22, echo: 0.3, notes: [0],
    make: () => struck(587.33, [1, 2.57], { attack: 0.002, decay: 0.12 }),
  },
};
