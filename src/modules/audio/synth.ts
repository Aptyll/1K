/**
 * Turns short descriptions into samples. Every sound in the game is made here, from tones and
 * filtered noise, so there are no recordings to download or license.
 */
export const SAMPLE_RATE = 32_000;
/** Loudness that every sound is brought to, so that the levels in the sound list mean something. */
const NORMAL_LOUDNESS = 0.1;
const TAU = Math.PI * 2;

export type Random = () => number;
/** Work that can pause at each yield. */
export type Steps<Result> = Generator<void, Result>;
/** Samples made between two pauses. */
const STEP = 16_384;

interface Shape {
  /** Seconds before it starts. */
  at?: number;
  gain?: number;
  /** Seconds to fade in. */
  attack?: number;
  /** Seconds at full strength. */
  hold?: number;
  /** Seconds to fade out to silence. */
  decay: number;
  /** Fast loud-soft wobble. Depth is 0 to 1. */
  flutter?: { rate: number; depth: number };
}

export interface Tone extends Shape {
  freq: number;
  /** Slides here, covering most of the way in `glide` seconds. */
  to?: number;
  glide?: number;
  wave?: 'sine' | 'triangle';
  /** A second tone that bends this one, for metal and glass. Fades in `decay` seconds. */
  fm?: { ratio: number; index: number; decay: number };
}

export interface Noise extends Shape {
  pass: 'low' | 'band' | 'high';
  /** Filter frequency, moving evenly from the first to the last over the whole sound. */
  noise: number | readonly [from: number, to: number];
  /** Sharpness of the filter. 0.7 is gentle, 8 nearly whistles. */
  q?: number;
}

export type Layer = Tone | Noise;

/** Something hard being hit: overtones that die away faster the higher they are. */
export function struck(freq: number, ratios: readonly number[], shape: Shape): Tone[] {
  return ratios.map((ratio, i) => ({
    ...shape,
    freq: freq * ratio,
    gain: (shape.gain ?? 1) / (1 + i * 0.8),
    decay: shape.decay / ratio ** 0.7,
  }));
}

/** Repeatable, so that a sound is the same every time the game loads. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
}

const lengthOf = ({ at = 0, attack = 0.002, hold = 0, decay }: Shape): number => at + attack + hold + decay;

/** Per sample, what is left of something that falls by 60 dB in this many seconds. */
const fall = (seconds: number): number => Math.exp(-6.9 / (seconds * SAMPLE_RATE));

/** Fades a layer in and out, and mixes it in. Multiplies step by step, because `Math.exp` per sample is slow. */
function mix(out: Float32Array, layer: Float32Array, { at = 0, gain = 1, attack = 0.002, hold = 0, decay, flutter }: Shape): void {
  const start = Math.round(at * SAMPLE_RATE);
  const rise = attack * SAMPLE_RATE;
  const fadeFrom = rise + hold * SAMPLE_RATE;
  const ending = 0.004 * SAMPLE_RATE;
  const falling = fall(decay);
  let strength = gain;
  for (let i = 0; i < layer.length; i++) {
    let level = strength;
    if (i < rise) level *= i / rise;
    else if (i > fadeFrom) strength *= falling;
    if (i > layer.length - ending) level *= (layer.length - i) / ending;
    if (flutter) level *= 1 - flutter.depth * (0.5 + 0.5 * Math.sin((TAU * flutter.rate * i) / SAMPLE_RATE));
    out[start + i]! += layer[i]! * level;
  }
}

const emptyLayer = ({ attack = 0.002, hold = 0, decay }: Shape) => new Float32Array(Math.floor((attack + hold + decay) * SAMPLE_RATE));

function* makeTone(tone: Tone): Steps<Float32Array> {
  const samples = emptyLayer(tone);
  const { freq, to = freq, glide = 0.05, wave = 'sine', fm } = tone;
  const step = TAU / SAMPLE_RATE;
  const gliding = Math.exp(-3 / (glide * SAMPLE_RATE));
  const unbending = fm ? fall(fm.decay) : 0;
  let away = freq - to;
  let index = fm?.index ?? 0;
  let phase = 0;
  let bend = 0;
  for (let i = 0; i < samples.length; i++) {
    if (i % STEP === STEP - 1) yield;
    const f = to + away;
    away *= gliding;
    phase += step * f;
    let angle = phase;
    if (fm) {
      bend += step * f * fm.ratio;
      angle += Math.sin(bend) * index;
      index *= unbending;
    }
    const sine = Math.sin(angle);
    // A few overtones, as a triangle wave has, without its harsh corners.
    samples[i] = wave === 'triangle' ? sine * (0.72 + 0.44 * sine * sine) : sine;
  }
  return samples;
}

function* makeNoise(layer: Noise, random: Random): Steps<Float32Array> {
  const samples = emptyLayer(layer);
  const { noise, pass, q = 0.7 } = layer;
  const [from, to] = typeof noise === 'number' ? [noise, noise] : noise;
  const damping = 1 / q;
  let g = 0;
  let a = 0;
  let low = 0;
  let band = 0;
  for (let i = 0; i < samples.length; i++) {
    if (i % STEP === STEP - 1) yield;
    if (i % 16 === 0) {
      g = Math.tan((Math.PI * from * (to / from) ** (i / samples.length)) / SAMPLE_RATE);
      a = 1 / (1 + g * (g + damping));
    }
    const white = random() * 2 - 1;
    const input = white - low;
    const middle = a * (band + g * input);
    const bottom = low + g * middle;
    band = 2 * middle - band;
    low = 2 * bottom - low;
    samples[i] = pass === 'low' ? bottom : pass === 'band' ? middle * damping : white - damping * middle - bottom;
  }
  return samples;
}

/**
 * How loud it seems, from its loudest tenth of a second. Low notes count for less, because
 * ears and laptop speakers both miss them.
 */
export function loudnessOf(samples: Float32Array): number {
  const window = Math.floor(SAMPLE_RATE / 10);
  const smoothing = 1 - Math.exp((-TAU * 150) / SAMPLE_RATE);
  let low = 0;
  let energy = 0;
  let loudest = 0;
  const squares = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    low += (samples[i]! - low) * smoothing;
    squares[i] = (samples[i]! - low) ** 2;
    energy += squares[i]! - (i >= window ? squares[i - window]! : 0);
    loudest = Math.max(loudest, energy);
  }
  return Math.sqrt(loudest / window);
}

/**
 * Makes a sound a little at a time, so that a long one can be spread over several frames.
 * `drive` squeezes the peaks, which adds weight. 0 is clean.
 */
export function* renderInSteps(layers: readonly Layer[], random: Random, drive = 0): Steps<Float32Array<ArrayBuffer>> {
  const samples = new Float32Array(Math.ceil(Math.max(...layers.map(lengthOf)) * SAMPLE_RATE) + 1);
  for (const layer of layers) {
    mix(samples, yield* 'freq' in layer ? makeTone(layer) : makeNoise(layer, random), layer);
    yield;
  }
  if (drive) for (let i = 0; i < samples.length; i++) samples[i] = Math.tanh(samples[i]! * drive);
  const scale = NORMAL_LOUDNESS / Math.max(loudnessOf(samples), 1e-6);
  for (let i = 0; i < samples.length; i++) samples[i]! *= scale;
  return samples;
}
