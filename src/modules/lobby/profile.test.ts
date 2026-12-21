import { afterEach, expect, test, vi } from 'vitest';
import { isNewcomer, loadDifficulty, loadName, markPlayed, recordWin, rememberDifficulty } from './profile';

function stubStorage(): void {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
}

afterEach(() => void vi.unstubAllGlobals());

test('a guest gets a name even where storage is blocked', () => {
  expect(loadName()).toMatch(/^\w+ \w+$/);
});

test('the computer is easy until the first win, then normal, then as last chosen', () => {
  stubStorage();
  rememberDifficulty('hard');
  expect(loadDifficulty()).toBe('easy');
  expect(recordWin()).toBe(true);
  expect(loadDifficulty()).toBe('normal');
  rememberDifficulty('easy');
  expect(recordWin()).toBe(false);
  expect(loadDifficulty()).toBe('easy');
});

test('somebody stays a newcomer until they have played, also after a reload', () => {
  expect(isNewcomer()).toBe(false);
  stubStorage();
  expect(isNewcomer()).toBe(true);
  expect(isNewcomer()).toBe(true);
  markPlayed();
  expect(isNewcomer()).toBe(false);
});
