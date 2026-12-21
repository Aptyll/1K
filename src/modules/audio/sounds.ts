import type { InterfaceSound, Role, Side } from '@contracts';
import { struck } from './synth';
import type { Layer, Random } from './synth';

/**
 * The sound list. Robots are glass and tight metal: pitched, bright, and quick to stop.
 * Nature is wood, breath and leaves: soft at the start, and slow to fade. Whatever has a
 * clear pitch is in D minor, so that it fits the music.
 */
type Fighter = Exclude<Role, 'harvester'>;
export type BattleSound =
  | `${Side}-${Fighter}-attack`
  | `${Side}-${'death' | 'giant-death' | 'giant-arrival' | 'place' | 'upgrade' | 'collapse' | 'building-shot'}`
  | 'burst' | 'building-hit' | 'sell'
  | 'core-hit' | 'core-shot' | 'core-alarm' | 'attack-alert'
  | 'shield-won' | 'shield-lost' | 'strip-won' | 'strip-lost'
  | 'wave' | 'income' | 'victory' | 'defeat' | 'draw';
export type SoundId = BattleSound | InterfaceSound;

/** Higher ones push out lower ones when too much plays at once. */
export const PRIORITY = { fight: 1, event: 2, own: 3, key: 4 } as const;

export interface SoundDef {
  bus: 'effects' | 'interface';
  priority: number;
  /** Decibels, against a common loudness. */
  level: number;
  /** Seconds before the same sound may start again, and how many may overlap. */
  gap: number;
  most: number;
  /** Different takes of it, so that repeats do not sound like a machine gun. */
  takes: number;
  /** How much echo, 0 to 1. */
  echo: number;
  drive: number;
  /** Turns the fight and the music down for a moment. */
  ducks?: boolean;
  make(random: Random): Layer[];
}

const D2 = 73.42;
const D3 = 146.83;
const A3 = 220;
const BB3 = 233.08;
const D4 = 293.66;
const F4 = 349.23;
const A4 = 440;
const D5 = 587.33;
const E5 = 659.26;
const A5 = 880;
const D6 = 1174.66;

const WOOD = [1, 2.57, 4.95] as const;
const METAL = [1, 1.51, 2.36, 3.9] as const;

const around = (random: Random, value: number, spread = 0.08): number => value * (1 + (random() * 2 - 1) * spread);

/** A soft glass bell, for notes that mean something. */
const bell = (freq: number, at: number, decay: number, gain = 1): Layer[] => [
  { freq, at, decay, gain, attack: 0.006, fm: { ratio: 2.003, index: 1.1, decay: decay * 0.3 } },
  { freq: freq * 2, at, decay: decay * 0.5, gain: gain * 0.22, attack: 0.004 },
];
/** A round horn, for notes that carry weight. */
const horn = (freq: number, at: number, hold: number, gain = 1): Layer[] => [
  { freq, at, hold, attack: 0.05, decay: 0.7, gain, wave: 'triangle', fm: { ratio: 1, index: 0.9, decay: 1.5 } },
  { freq: freq * 1.004, at, hold, attack: 0.09, decay: 0.8, gain: gain * 0.6, wave: 'triangle' },
];
/** Small pieces falling, each later and quieter. */
const pieces = (random: Random, count: number, from: number, spread: number, piece: (at: number, gain: number) => Layer[]): Layer[] =>
  Array.from({ length: count }, (_, i) => piece(from + ((i + random()) / count) * spread, 1 - (i / count) * 0.7)).flat();

const base = { bus: 'effects', priority: PRIORITY.fight, level: -14, gap: 0.06, most: 3, takes: 3, echo: 0.08, drive: 0 } as const;
const button = { bus: 'interface', priority: PRIORITY.own, level: -12, gap: 0.04, most: 2, takes: 1, echo: 0, drive: 0 } as const;
const event = { ...base, priority: PRIORITY.event, level: -9, gap: 0.1, most: 2, takes: 2, echo: 0.15 } as const;
const key = { ...base, priority: PRIORITY.key, level: -1, gap: 0.5, most: 1, takes: 1, echo: 0.3, ducks: true } as const;

export const SOUNDS: Record<SoundId, SoundDef> = {
  // Robot attacks
  'robots-tank-attack': {
    ...base, level: -11, drive: 1.4,
    make: (r) => [
      { freq: around(r, 170), to: 62, glide: 0.08, decay: 0.24 },
      { freq: around(r, 466), decay: 0.2, gain: 0.9, fm: { ratio: 1.41, index: 2.6, decay: 0.14 } },
      { noise: [3400, 1400], pass: 'band', decay: 0.07, gain: 1.6 },
    ],
  },
  'robots-runner-attack': {
    ...base, level: -16,
    make: (r) => [
      { freq: around(r, A5), decay: 0.12, gain: 0.8, fm: { ratio: 2.76, index: 1.5, decay: 0.08 } },
      { noise: [3200, 5600], pass: 'band', q: 1.4, attack: 0.008, decay: 0.05, gain: 0.8 },
    ],
  },
  'robots-shooter-attack': {
    ...base, level: -15, gap: 0.14, takes: 5,
    make: (r) => [
      { freq: around(r, A4), to: D4, glide: 0.12, decay: 0.2, gain: 0.8, fm: { ratio: 3.01, index: 1.6, decay: 0.12 }, flutter: { rate: 62, depth: 0.55 } },
      { noise: 4200, pass: 'band', q: 1, decay: 0.09, gain: 0.45, flutter: { rate: 62, depth: 0.9 } },
    ],
  },
  'robots-giant-attack': {
    ...base, level: -6, gap: 0.12, most: 2, echo: 0.25, drive: 1.8,
    make: (r) => [
      { freq: around(r, 128), to: 40, glide: 0.2, decay: 0.75 },
      { noise: [1500, 220], pass: 'low', decay: 0.4, gain: 0.8 },
      ...struck(around(r, 330), METAL, { decay: 0.7, gain: 0.7 }),
      { noise: [4200, 1200], pass: 'band', decay: 0.12, gain: 1.3 },
    ],
  },
  // Nature attacks
  'nature-tank-attack': {
    ...base, level: -11,
    make: (r) => [
      ...struck(around(r, 142), WOOD, { attack: 0.004, decay: 0.32 }),
      ...struck(around(r, 340), WOOD, { attack: 0.004, decay: 0.14, gain: 0.7 }),
      { noise: [800, 260], pass: 'low', attack: 0.006, decay: 0.16, gain: 0.9 },
    ],
  },
  'nature-runner-attack': {
    ...base, level: -16,
    make: (r) => [
      { noise: [1300, 2600], pass: 'band', q: 1.6, attack: 0.025, decay: 0.09, gain: 1 },
      ...struck(around(r, 520), WOOD, { at: 0.02, decay: 0.08, gain: 0.45 }),
    ],
  },
  'nature-shooter-attack': {
    ...base, level: -15, gap: 0.14, takes: 5,
    make: (r) => [
      { freq: around(r, A3), to: D4, glide: 0.1, attack: 0.02, decay: 0.2, gain: 0.7 },
      { noise: [900, 1700], pass: 'band', q: 2, attack: 0.02, decay: 0.18, gain: 0.9 },
    ],
  },
  'nature-giant-attack': {
    ...base, level: -6, gap: 0.12, most: 2, echo: 0.25, drive: 1.2,
    make: (r) => [
      ...struck(around(r, 74), WOOD, { attack: 0.008, decay: 1 }),
      ...struck(around(r, 225), WOOD, { attack: 0.006, decay: 0.4, gain: 0.8 }),
      { freq: around(r, 98), to: 66, glide: 0.3, attack: 0.03, decay: 0.7, gain: 0.5, fm: { ratio: 0.5, index: 1.2, decay: 0.5 } },
      { noise: [2100, 600], pass: 'band', attack: 0.05, decay: 0.6, gain: 1.4, flutter: { rate: 17, depth: 0.5 } },
    ],
  },

  // Endings
  'robots-death': {
    ...base, level: -13, gap: 0.08,
    make: (r) => [
      { freq: around(r, D4), to: 82, glide: 0.22, decay: 0.32, gain: 0.7, fm: { ratio: 1.5, index: 1.5, decay: 0.25 } },
      ...pieces(r, 3, 0.05, 0.22, (at, gain) => struck(around(r, 900, 0.35), METAL, { at, gain: gain * 0.3, decay: 0.09 })),
    ],
  },
  'nature-death': {
    ...base, level: -13, gap: 0.08,
    make: (r) => [
      { noise: [1100, 320], pass: 'band', attack: 0.03, decay: 0.38, gain: 1 },
      ...pieces(r, 3, 0, 0.16, (at, gain) => struck(around(r, 330, 0.3), WOOD, { at, gain: gain * 0.4, decay: 0.1 })),
    ],
  },
  'robots-giant-death': {
    ...event, level: -6, echo: 0.3, drive: 1.3,
    make: (r) => [
      { freq: A3, to: 36, glide: 0.7, decay: 1.2, gain: 0.8, fm: { ratio: 1.5, index: 2.2, decay: 0.9 } },
      { noise: [1800, 150], pass: 'low', at: 0.25, decay: 0.8, gain: 0.8 },
      ...pieces(r, 7, 0.2, 0.8, (at, gain) => struck(around(r, 480, 0.5), METAL, { at, gain: gain * 0.35, decay: 0.22 })),
    ],
  },
  'nature-giant-death': {
    ...event, level: -6, echo: 0.3,
    make: (r) => [
      { freq: 110, to: 49, glide: 0.8, attack: 0.08, decay: 1.2, gain: 0.7, fm: { ratio: 0.5, index: 1.6, decay: 1 } },
      { noise: [1500, 260], pass: 'band', attack: 0.15, decay: 1.1, gain: 0.9, flutter: { rate: 13, depth: 0.5 } },
      ...pieces(r, 7, 0.05, 0.7, (at, gain) => struck(around(r, 210, 0.45), WOOD, { at, gain: gain * 0.5, decay: 0.2 })),
    ],
  },
  // A giant takes the field: rare, and a warning when it is not yours. These rise, and the deaths fall.
  'robots-giant-arrival': {
    ...event, priority: PRIORITY.own, level: -8, gap: 2, most: 1, takes: 1, echo: 0.35, drive: 1.3,
    make: () => [
      // An engine winding up under two iron footsteps, and a lock snapping shut.
      { freq: 55, to: A3, glide: 1.1, attack: 0.25, hold: 0.55, decay: 0.5, gain: 0.55, fm: { ratio: 2, index: 2.4, decay: 3 }, flutter: { rate: 24, depth: 0.35 } },
      ...[0, 0.5].flatMap((at): Layer[] => [
        { freq: 120, to: 42, glide: 0.1, at, decay: 0.45 },
        ...struck(D3 * 2, METAL, { at, decay: 0.45, gain: 0.45 }),
        { noise: [2800, 700], pass: 'band', at, decay: 0.1, gain: 0.9 },
      ]),
      ...struck(A4, METAL, { at: 0.95, decay: 0.7, gain: 0.6 }),
    ],
  },
  'nature-giant-arrival': {
    ...event, priority: PRIORITY.own, level: -8, gap: 2, most: 1, takes: 1, echo: 0.4,
    make: (r) => [
      // Something old draws breath and calls, while roots creak.
      { noise: [320, 1400], pass: 'band', q: 1.4, attack: 0.45, decay: 0.7, gain: 1.8 },
      { freq: D2, to: D3, glide: 0.7, at: 0.2, attack: 0.3, hold: 0.45, decay: 0.8, gain: 0.6, fm: { ratio: 0.5, index: 1.8, decay: 3 }, flutter: { rate: 11, depth: 0.4 } },
      { freq: D3, to: D4, glide: 0.7, at: 0.3, attack: 0.35, hold: 0.35, decay: 0.8, gain: 0.8, fm: { ratio: 1.01, index: 1.3, decay: 3 } },
      ...pieces(r, 6, 0.05, 0.8, (at, gain) => struck(around(r, 240, 0.4), WOOD, { at, attack: 0.006, gain: gain * 0.4, decay: 0.16 })),
    ],
  },
  burst: {
    ...base, level: -12, gap: 0.12, most: 2,
    make: () => [{ noise: [1600, 180], pass: 'low', attack: 0.004, decay: 0.38 }],
  },

  // Buildings
  'robots-place': {
    ...event,
    make: (r) => [
      { freq: around(r, 120, 0.03), to: 60, glide: 0.05, decay: 0.2 },
      { freq: D3, to: D4, glide: 0.22, at: 0.06, attack: 0.03, hold: 0.08, decay: 0.16, gain: 0.35, fm: { ratio: 2, index: 1.2, decay: 0.4 } },
      ...struck(A4, METAL, { at: 0.3, decay: 0.2, gain: 0.5 }),
      { noise: 3000, pass: 'band', at: 0.3, decay: 0.03, gain: 0.5 },
    ],
  },
  'nature-place': {
    ...event,
    make: (r) => [
      { noise: [500, 160], pass: 'low', attack: 0.008, decay: 0.24, gain: 1.4 },
      { freq: D3, to: A3, glide: 0.3, at: 0.05, attack: 0.08, hold: 0.08, decay: 0.25, gain: 0.35, flutter: { rate: 26, depth: 0.4 } },
      ...pieces(r, 5, 0.12, 0.3, (at, gain) => [{ noise: around(r, 2600, 0.3), pass: 'band', q: 3, at, attack: 0.01, decay: 0.07, gain: 0.7 * gain }]),
      ...struck(D4, WOOD, { at: 0.34, decay: 0.24, gain: 0.5 }),
    ],
  },
  'robots-upgrade': {
    ...event, takes: 1,
    make: () => [D4, A4, E5].flatMap((freq, i) => struck(freq, METAL, { at: i * 0.09, decay: 0.45, gain: 0.6 })),
  },
  'nature-upgrade': {
    ...event, takes: 1,
    make: () => [
      ...[D4, A4, E5].flatMap((freq, i) => struck(freq, WOOD, { at: i * 0.09, attack: 0.006, decay: 0.5, gain: 0.7 })),
      { noise: [900, 2800], pass: 'band', attack: 0.15, decay: 0.3, gain: 0.35 },
    ],
  },
  sell: {
    ...event, takes: 1, level: -11,
    make: () => [...bell(A5, 0, 0.18, 0.7), ...bell(D5, 0.08, 0.3), { noise: [900, 300], pass: 'low', decay: 0.16, gain: 0.5 }],
  },
  'robots-collapse': {
    ...event, level: -5, echo: 0.3, drive: 1.3,
    make: (r) => [
      { freq: 105, to: 36, glide: 0.25, decay: 0.8 },
      { noise: [2400, 180], pass: 'low', decay: 0.9, gain: 0.9 },
      ...pieces(r, 9, 0.06, 0.8, (at, gain) => struck(around(r, 620, 0.5), METAL, { at, gain: gain * 0.7, decay: 0.16 })),
    ],
  },
  'nature-collapse': {
    ...event, level: -5, echo: 0.3,
    make: (r) => [
      ...struck(82, WOOD, { decay: 0.7 }),
      { noise: [1300, 180], pass: 'low', attack: 0.02, decay: 1, gain: 0.9 },
      ...pieces(r, 9, 0, 0.7, (at, gain) => struck(around(r, 300, 0.45), WOOD, { at, gain: gain * 0.9, decay: 0.14 })),
    ],
  },
  'robots-building-shot': {
    ...base, level: -15, gap: 0.1, most: 2,
    make: (r) => [
      { freq: around(r, D4), to: D3, glide: 0.07, decay: 0.16, fm: { ratio: 2.01, index: 1.4, decay: 0.08 } },
      { noise: 2400, pass: 'band', decay: 0.04, gain: 0.5 },
    ],
  },
  'nature-building-shot': {
    ...base, level: -15, gap: 0.1, most: 2,
    make: (r) => [
      ...struck(around(r, A3), WOOD, { attack: 0.006, decay: 0.16 }),
      { noise: [700, 1300], pass: 'band', attack: 0.015, decay: 0.12, gain: 0.7 },
    ],
  },
  'building-hit': {
    ...base, level: -17, gap: 0.12, most: 2,
    make: (r) => [{ freq: around(r, 180), to: 90, glide: 0.04, decay: 0.12 }, { noise: [900, 400], pass: 'band', decay: 0.08, gain: 0.7 }],
  },

  // Cores and land
  'core-shot': {
    ...event, level: -10, takes: 2, gap: 0.2,
    make: (r) => [
      { freq: around(r, A3, 0.03), to: D2, glide: 0.18, decay: 0.45, fm: { ratio: 1.01, index: 1.2, decay: 0.3 } },
      { noise: [1800, 300], pass: 'low', decay: 0.22, gain: 0.5 },
    ],
  },
  'core-hit': {
    ...event, level: -8, takes: 3, gap: 0.22, drive: 1.3,
    make: (r) => [
      { freq: around(r, 115), to: 48, glide: 0.09, decay: 0.4 },
      ...struck(around(r, D4, 0.02), METAL, { decay: 0.6, gain: 0.7 }),
      { noise: [700, 200], pass: 'low', decay: 0.14, gain: 0.6 },
    ],
  },
  /** Two falling notes. Repeats at most every few seconds, so that it stays a warning and not a siren. */
  'core-alarm': {
    ...key, level: -4, gap: 6, ducks: false,
    make: () => [...horn(A4, 0, 0.1), ...horn(F4, 0.24, 0.16), ...horn(A4, 0.62, 0.1, 0.8), ...horn(F4, 0.86, 0.16, 0.8)],
  },
  /** A fight out of view. Lighter than the core's alarm, and from the side where it happens. */
  'attack-alert': { ...event, priority: PRIORITY.own, level: -7, gap: 5, most: 1, takes: 1, make: () => [...bell(F4, 0, 0.25), ...bell(D4, 0.14, 0.4)] },
  'shield-won': {
    ...key, level: 0,
    make: (r) => [
      { freq: 90, to: 36, glide: 0.3, decay: 1.1, gain: 1 },
      { noise: [6000, 900], pass: 'high', decay: 0.5, gain: 0.35 },
      ...pieces(r, 12, 0.02, 0.8, (at, gain) => struck(around(r, 2300, 0.4), METAL, { at, gain: gain * 0.16, decay: 0.2 })),
      ...horn(D4, 0.12, 0.2, 0.7), ...horn(A4, 0.34, 0.2, 0.8), ...horn(D5, 0.56, 0.5, 0.9),
    ],
  },
  'shield-lost': {
    ...key, level: 0,
    make: (r) => [
      { freq: 82, to: 30, glide: 0.5, decay: 1.6, gain: 1.2 },
      { noise: [5000, 500], pass: 'high', decay: 0.6, gain: 0.35 },
      ...pieces(r, 12, 0.02, 1, (at, gain) => struck(around(r, 1500, 0.4), METAL, { at, gain: gain * 0.16, decay: 0.25 })),
      ...horn(A4, 0.12, 0.24, 0.8), ...horn(F4, 0.4, 0.24, 0.8), ...horn(BB3, 0.68, 0.6, 1), ...horn(D3, 0.68, 0.6, 0.8),
    ],
  },
  'strip-won': { ...key, level: -3, make: () => [...bell(A4, 0, 0.5, 0.8), ...bell(D5, 0.13, 0.9), ...horn(D4, 0.1, 0.1, 0.4)] },
  'strip-lost': { ...key, level: -3, make: () => [...horn(D4, 0, 0.08, 0.9), ...horn(BB3, 0.17, 0.2, 1), { freq: 100, to: 58, glide: 0.1, at: 0.17, decay: 0.4, gain: 0.8 }] },

  // The wave comes every few seconds all match, so it is a drum to play along to, not an alarm.
  wave: {
    ...key, level: -9, ducks: false, gap: 1,
    make: () => [
      { freq: 130, to: D2, glide: 0.06, decay: 0.55 },
      { freq: D3, decay: 0.4, gain: 0.4, attack: 0.004 },
      { noise: [500, 200], pass: 'low', decay: 0.1, gain: 0.5 },
      ...struck(D4, WOOD, { decay: 0.2, gain: 0.7 }),
    ],
  },
  income: { ...event, priority: PRIORITY.own, level: -19, takes: 1, gap: 1, make: () => [...bell(D6, 0, 0.16, 0.8), ...bell(D6 * 1.5, 0.07, 0.3)] },
  victory: {
    ...key, level: 0, echo: 0.4,
    make: () => [
      ...horn(D4, 0, 0.2, 0.8), ...horn(A4, 0.28, 0.2, 0.8), ...horn(D5, 0.56, 0.2, 0.8),
      ...[D4, D4 * 1.26, A4, D5, E5].flatMap((freq, i) => horn(freq, 0.98, 1.3, 0.6 - i * 0.04)),
      ...bell(D6, 1, 1.6, 0.4), ...bell(A5, 1.14, 1.6, 0.4), ...bell(D6 * 1.5, 1.28, 1.8, 0.3),
      { freq: 110, to: D2, glide: 0.08, at: 0.98, decay: 1.4, gain: 1 },
    ],
  },
  defeat: {
    ...key, level: 0, echo: 0.4,
    make: () => [
      ...horn(A4, 0, 0.3, 0.7), ...horn(F4, 0.42, 0.3, 0.7), ...horn(E5 / 2, 0.84, 0.3, 0.7),
      ...[D3, A3, D4, F4].flatMap((freq) => horn(freq, 1.3, 1.1, 0.5)),
      { freq: 90, to: 37, glide: 0.4, at: 1.3, decay: 1.8, gain: 1 },
    ],
  },
  draw: { ...key, level: -1, echo: 0.4, make: () => [...horn(D4, 0, 0.3), ...horn(A4, 0.4, 0.3), ...[D3, A3, E5 / 2, A4].flatMap((freq) => horn(freq, 0.8, 1, 0.6))] },

  // Interface
  'ui-click': { ...button, make: () => [{ freq: 740, to: 520, glide: 0.02, decay: 0.05 }, { noise: 3800, pass: 'band', decay: 0.012, gain: 0.5 }] },
  'ui-tick': { ...button, level: -10, make: () => [{ freq: D5, decay: 0.09, attack: 0.003 }, { freq: D6, decay: 0.05, gain: 0.3 }] },
  'ui-open': { ...button, make: () => [{ freq: D4, to: A4, glide: 0.08, attack: 0.01, decay: 0.16 }] },
  'ui-close': { ...button, make: () => [{ freq: A4, to: D4, glide: 0.08, attack: 0.01, decay: 0.16 }] },
  'ui-select': { ...button, level: -15, make: () => [{ freq: A4, decay: 0.06, attack: 0.003 }, { freq: A5, decay: 0.03, gain: 0.35 }] },
  'ui-order': { ...button, level: -14, make: () => [{ freq: D4, decay: 0.07, attack: 0.003 }, { freq: A4, at: 0.05, decay: 0.09, attack: 0.003 }] },
  'ui-attack-order': { ...button, level: -13, make: () => [{ freq: A4, decay: 0.07, wave: 'triangle' }, { freq: D5, at: 0.05, decay: 0.1, wave: 'triangle' }, { noise: 2600, pass: 'band', decay: 0.03, gain: 0.4 }] },
  'ui-refused': { ...button, level: -10, gap: 0.2, make: () => [{ freq: 196, decay: 0.1, wave: 'triangle' }, { freq: 185, at: 0.11, decay: 0.16, wave: 'triangle' }] },
};
