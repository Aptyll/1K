import { expect, test, vi } from 'vitest';
import { DEFAULTS, createStore, repair } from './store';

function memory(initial?: string): Storage {
  const saved = new Map(initial === undefined ? [] : [['settings', initial]]);
  return { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) } as Storage;
}

test('a change is saved, announced, and still there next time', () => {
  const storage = memory();
  const settings = createStore(() => storage);
  let heard = 0;
  const stop = settings.subscribe(() => heard++);
  settings.change('audio', { music: 0.2 });
  stop();
  settings.change('controls', { keys: { stop: ['X'] } });
  expect(heard).toBe(1);
  const later = createStore(() => storage).current;
  expect(later.audio).toEqual({ ...DEFAULTS.audio, music: 0.2 });
  expect(later.controls.keys).toEqual({ stop: ['X'] });
});

test('reset only touches its own section and never the defaults', () => {
  const settings = createStore(memory);
  settings.change('audio', { music: 0 });
  settings.change('graphics', { frameLimit: 60 });
  settings.reset('audio');
  expect(settings.current.audio).toEqual(DEFAULTS.audio);
  expect(settings.current.graphics.frameLimit).toBe(60);
  expect(DEFAULTS.audio.music).toBe(0.6);
});

test('a damaged or old file never breaks the game', () => {
  expect(createStore(() => memory('{oops')).current).toEqual(DEFAULTS);
  expect(repair([1, 2])).toEqual(DEFAULTS);
  const fixed = repair({ audio: { music: 7, master: 0.5, old: 1 }, gameplay: { healthBars: 'maybe' }, controls: { keys: { stop: 'S' } } });
  expect(fixed).toEqual({ ...DEFAULTS, audio: { ...DEFAULTS.audio, master: 0.5 } });
});

test('settings still work where the browser blocks storage', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const settings = createStore(() => {
    throw new Error('blocked');
  });
  expect(settings.current).toEqual(DEFAULTS);
  settings.change('audio', { music: 0 });
  expect(settings.current.audio.music).toBe(0);
  warn.mockRestore();
});
