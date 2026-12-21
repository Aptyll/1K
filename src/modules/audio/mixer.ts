import type { Settings } from '@contracts';
import { SAMPLE_RATE, createRandom } from './synth';

export type Bus = 'music' | 'effects' | 'interface';
type Samples = Float32Array<ArrayBuffer>;

export interface Playing {
  bus: Bus;
  /** Decibels. */
  level: number;
  /** Multiplies the level. */
  gain?: number;
  pan?: number;
  echo?: number;
  /** Speed, and so pitch. */
  rate?: number;
  /** On the mixer's clock. Now if left out. */
  at?: number;
  /** Stays at full volume while a key moment turns the rest down. */
  steady?: boolean;
}

/** How far the fight and the music step back for a key moment, and for how long. */
const DUCKED = 0.4;
const DUCK_SECONDS = 0.9;
/** Lets the default sliders land at a comfortable level. */
const HEADROOM = 7.5;
const fromDecibels = (level: number): number => 10 ** (level / 20);

/** Plays samples through one volume per slider, a shared echo, and a limiter that stops clipping. */
export class Mixer {
  private readonly buses: Record<Bus, GainNode>;
  private readonly echoSends: Record<Bus, GainNode>;
  /** Effects that make way for a key moment go through here. */
  private readonly fight: GainNode;
  private readonly dips: GainNode[] = [];
  private readonly echo: ConvolverNode;
  private readonly buffers = new WeakMap<Samples, AudioBuffer>();

  constructor(private readonly context: BaseAudioContext) {
    // Lowered first, so that the limiter only works in the loudest moments.
    const limiter = new DynamicsCompressorNode(context, { threshold: -8, knee: 6, ratio: 16, attack: 0.002, release: 0.12 });
    // Browsers make a compressor's output louder by themselves. This takes it back.
    const output = new GainNode(context, { gain: 0.78 });
    limiter.connect(output).connect(context.destination);

    const bus = (dips: boolean): GainNode => {
      const volume = new GainNode(context, { gain: 0 });
      const dip = new GainNode(context);
      volume.connect(dip).connect(limiter);
      if (dips) this.dips.push(dip);
      return volume;
    };
    this.buses = { music: bus(true), effects: bus(false), interface: bus(false) };
    this.fight = new GainNode(context);
    this.fight.connect(this.buses.effects);
    this.dips.push(this.fight);

    this.echo = new ConvolverNode(context, { buffer: this.openAir() });
    this.echoSends = {
      music: new GainNode(context), effects: new GainNode(context), interface: new GainNode(context),
    };
    this.echo.connect(limiter);
    for (const send of Object.values(this.echoSends)) send.connect(this.echo);
  }

  get now(): number {
    return this.context.currentTime;
  }

  setVolumes({ master, music, effects, interface: buttons }: Settings['audio'], effectsScale = 1): void {
    const volumes = { music, effects: effects * effectsScale, interface: buttons };
    for (const [name, volume] of Object.entries(volumes) as [Bus, number][]) {
      // Squared, because ears hear loudness that way: half way along then sounds about half as loud.
      const gain = (volume * master) ** 2 * HEADROOM;
      this.buses[name].gain.setTargetAtTime(gain, this.now, 0.02);
      this.echoSends[name].gain.setTargetAtTime(gain, this.now, 0.02);
    }
  }

  /** Returns a function that ends it early, without a click. */
  play(samples: Samples, { bus, level, gain = 1, pan = 0, echo = 0, rate = 1, at = this.now, steady = false }: Playing): () => void {
    const source = new AudioBufferSourceNode(this.context, { buffer: this.bufferOf(samples), playbackRate: rate });
    const volume = new GainNode(this.context, { gain: fromDecibels(level) * gain });
    const panner = new StereoPannerNode(this.context, { pan });
    source.connect(volume).connect(panner);
    panner.connect(bus === 'effects' && !steady ? this.fight : this.buses[bus]);
    if (echo) panner.connect(new GainNode(this.context, { gain: echo })).connect(this.echoSends[bus]);
    source.start(at);
    return () => {
      volume.gain.setTargetAtTime(0, this.now, 0.015);
      source.stop(this.now + 0.08);
    };
  }

  /** Turns the fight and the music down for a moment. */
  duck(): void {
    for (const { gain } of this.dips) {
      gain.cancelScheduledValues(this.now);
      gain.setTargetAtTime(DUCKED, this.now, 0.03);
      gain.setTargetAtTime(1, this.now + DUCK_SECONDS, 0.35);
    }
  }

  private bufferOf(samples: Samples): AudioBuffer {
    let buffer = this.buffers.get(samples);
    if (!buffer) {
      buffer = new AudioBuffer({ length: samples.length, sampleRate: SAMPLE_RATE });
      buffer.copyToChannel(samples, 0);
      this.buffers.set(samples, buffer);
    }
    return buffer;
  }

  /** A short, soft echo, as in a wide valley. */
  private openAir(): AudioBuffer {
    const seconds = 1.6;
    const { sampleRate } = this.context;
    const buffer = new AudioBuffer({ length: seconds * sampleRate, sampleRate, numberOfChannels: 2 });
    for (let channel = 0; channel < 2; channel++) {
      const random = createRandom(channel + 11);
      const samples = buffer.getChannelData(channel);
      let soft = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / sampleRate;
        // Air swallows high notes first, so the echo grows darker.
        soft += (random() * 2 - 1 - soft) * (0.08 + 0.4 * Math.exp(-t * 5));
        samples[i] = soft * Math.min(1, t / 0.012) * Math.exp((-6.9 * t) / seconds);
      }
    }
    return buffer;
  }
}
