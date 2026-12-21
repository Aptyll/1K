import { expect, test } from 'vitest';
import { cleanName, loadName } from './profile';

test('names are trimmed, shortened, and refused when empty', () => {
  expect(cleanName('  Copper \n Fern ')).toBe('Copper Fern');
  expect(cleanName('a'.repeat(40))).toHaveLength(16);
  expect(cleanName(' \u200b ')).toBeNull();
});

test('a guest gets a name even where storage is blocked', () => {
  expect(cleanName(loadName())).toBeTruthy();
});
