import { describe, expect, test } from 'vitest';
import { FIELD } from '@contracts';
import type { CameraView, MatchEvent } from '@contracts';
import { Heat, cuesFor, hear, warningAt } from './battle';
import { Conductor, nearestPitch } from './conductor';
import type { Mixer } from './mixer';
import { STEPS_PER_WAVE, notesAt } from './score';
import { SOUNDS } from './sounds';
import type { SoundId } from './sounds';
import { createRandom, loudnessOf, renderInSteps } from './synth';
import { Voices } from './voices';

function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value as T;
  }
}

describe('sounds', () => {
  test.each(Object.keys(SOUNDS) as SoundId[])('%s is clean, equally loud and ends in silence', (id) => {
    const random = createRandom(1);
    const samples = finish(renderInSteps(SOUNDS[id].make(random), random, SOUNDS[id].drive));
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(loudnessOf(samples)).toBeCloseTo(0.1, 3);
    expect(Math.abs(samples[0]!)).toBeLessThan(0.01);
    expect(Math.abs(samples.at(-2)!)).toBeLessThan(0.01);
    // A peak far above the rest is a click, and would push the limiter.
    expect(Math.max(...samples.map(Math.abs))).toBeLessThan(1);
  });
});

describe('voices', () => {
  const request = (id: SoundId, side = 'robots') => ({ id, side, length: 1 });
  const fill = (voices: Voices, id: SoundId, side: string, count: number) => {
    const def = { ...SOUNDS[id], gap: 0, most: 99 };
    let played = 0;
    for (let i = 0; i < count; i++) {
      if (voices.request(request(id, side), def, 0) === null) continue;
      voices.started(request(id, side), def, 0, () => {});
      played++;
    }
    return played;
  };

  test('one side cannot crowd out the other', () => {
    const voices = new Voices();
    expect(fill(voices, 'robots-shooter-attack', 'robots', 100)).toBeLessThan(10);
    expect(voices.request(request('nature-tank-attack', 'nature'), SOUNDS['nature-tank-attack'], 0)).not.toBeNull();
  });

  test('a key moment always gets through, in place of something lesser', () => {
    const voices = new Voices();
    fill(voices, 'robots-collapse', 'robots', 100);
    expect(voices.request(request('robots-collapse'), { ...SOUNDS['robots-collapse'], gap: 0, most: 99 }, 0)).toBeNull();
    expect(voices.request(request('shield-lost'), SOUNDS['shield-lost'], 0)).not.toBeNull();
  });

  test('a sound heard over and over grows quieter, and recovers', () => {
    const voices = new Voices();
    const def = SOUNDS['robots-shooter-attack'];
    const short = { ...request('robots-shooter-attack'), length: 0.1 };
    const first = voices.request(short, def, 0)!;
    for (let i = 0; i < 20; i++) voices.started(short, def, i * 0.2, () => {});
    expect(voices.request(short, def, 4.2)).toBeLessThan(first * 0.7);
    expect(voices.request(short, def, 30)).toBeCloseTo(first, 2);
  });
});

describe('battle', () => {
  const view: CameraView = { eye: [0, 45, 40], target: [0, 0, 0], fovY: 0.35 };

  test('the same event means different things to the two sides', () => {
    const broken: MatchEvent = { type: 'shield-broken', side: 'robots', shieldsLeft: 2, blastRadius: 14 };
    expect(cuesFor(broken, 'robots')[0]!.sound).toBe('shield-lost');
    expect(cuesFor(broken, 'nature')[0]!.sound).toBe('shield-won');
    const hit: MatchEvent = { type: 'base-hit', side: 'robots', damage: 5 };
    expect(cuesFor(hit, 'robots').map(({ sound }) => sound)).toContain('core-alarm');
    expect(cuesFor(hit, 'nature').map(({ sound }) => sound)).not.toContain('core-alarm');
  });

  test('a fallen core is heard before the result', () => {
    const won: MatchEvent = { type: 'match-won', side: 'nature', reason: 'core' };
    const [fall, result] = cuesFor(won, 'robots');
    expect(fall!.sound).toBe('robots-collapse');
    expect(result!.sound).toBe('defeat');
    expect(result!.delay).toBeGreaterThan(fall!.delay ?? 0);
  });

  test('an attack out of view gives a warning, unless the core already has its alarm', () => {
    expect(warningAt({ x: 40, z: 2 }, 'robots')?.sound).toBe('attack-alert');
    expect(warningAt({ x: -FIELD.baseX, z: 0 }, 'robots')).toBeNull();
    expect(warningAt({ x: -FIELD.baseX, z: 0 }, 'nature')).not.toBeNull();
  });

  test('an enemy giant is announced however far away, and other units are not', () => {
    const spawned = (side: string, role: string) => ({ type: 'unit-spawned', buildingId: 1, unit: { side, role, x: 45, z: 0 } }) as unknown as MatchEvent;
    expect(cuesFor(spawned('nature', 'giant'), 'robots')).toMatchObject([{ sound: 'nature-giant-arrival', carries: true }]);
    expect(cuesFor(spawned('robots', 'giant'), 'robots')).toMatchObject([{ sound: 'robots-giant-arrival', carries: false }]);
    expect(cuesFor(spawned('nature', 'tank'), 'robots')).toEqual([]);
  });

  test('sounds come from where they happen on the screen', () => {
    const left = hear(view, { x: -15, z: 0 }, 16 / 9);
    const middle = hear(view, { x: 0, z: 0 }, 16 / 9);
    const far = hear(view, { x: 55, z: 0 }, 16 / 9);
    expect(left.pan).toBeLessThan(-0.2);
    expect(middle.pan).toBeCloseTo(0);
    expect(far.pan).toBeGreaterThan(0.5);
    expect(far.gain).toBeLessThan(middle.gain * 0.5);
    expect(far.gain).toBeGreaterThan(0);
  });

  test('the fight heats up faster than it cools', () => {
    const heat = new Heat();
    const attack = { type: 'unit-attacked' } as MatchEvent;
    for (let i = 0; i < 200; i++) heat.update([attack, attack], 0.05);
    const top = heat.value;
    expect(top).toBeGreaterThan(0.5);
    expect(top).toBeLessThanOrEqual(1);
    for (let i = 0; i < 80; i++) heat.update([], 0.05);
    expect(heat.value).toBeGreaterThan(top * 0.4);
  });
});

describe('music', () => {
  const count = (heat: number) =>
    Array.from({ length: STEPS_PER_WAVE }, (_, step) => notesAt(2, step, { heat, robotShare: 0.5 }).length).reduce((a, b) => a + b);

  test('gains notes as the fight grows, and is never silent', () => {
    expect(count(0)).toBeGreaterThan(10);
    expect(count(0.5)).toBeGreaterThan(count(0));
    expect(count(1)).toBeGreaterThan(count(0.5));
  });

  test('the side that holds the land plays the tune', () => {
    const tune = (robotShare: number) =>
      new Set(Array.from({ length: STEPS_PER_WAVE }, (_, step) => notesAt(0, step, { heat: 0, robotShare })).flat().map(({ instrument }) => instrument));
    expect(tune(1)).not.toContain('wood');
    expect(tune(0)).not.toContain('glass');
  });

  test('every note is near a recorded one, so none sounds sped up', () => {
    expect(nearestPitch([12, 19, 26], 24)).toEqual({ note: 26, rate: 2 ** (-2 / 12) });
  });

  test('plays each step once, with the wave on a first beat, at an uneven frame rate', () => {
    const played: number[] = [];
    const mixer = { now: 0, play: (_: unknown, { at }: { at: number }) => void played.push(at) };
    const conductor = new Conductor(mixer as unknown as Mixer, (instrument) => (instrument === 'pad' ? new Float32Array(1) : null));
    const beat = { everyTicks: 240, nextTick: 240 };
    for (let frame = 0; mixer.now < 47; frame++) {
      mixer.now += frame % 3 ? 0.013 : 0.041;
      const tick = Math.floor(mixer.now * 20);
      beat.nextTick = (Math.floor(tick / 240) + 1) * 240;
      conductor.update({ tick, beat, winner: null }, { heat: 0, robotShare: 0.5 });
    }
    // Three pad notes at the start of every three-second bar.
    const bars = played.filter((_, i) => i % 3 === 0);
    expect(bars.length).toBeGreaterThanOrEqual(15);
    for (const at of bars) expect(Math.abs(at - Math.round(at / 3) * 3)).toBeLessThan(0.06);
    expect(new Set(bars.map((at) => Math.round(at / 3))).size).toBe(bars.length);
  });
});
