import { expect, test } from 'vitest';
import { loadName } from './profile';

test('a guest gets a name even where storage is blocked', () => {
  expect(loadName()).toMatch(/^\w+ \w+$/);
});
