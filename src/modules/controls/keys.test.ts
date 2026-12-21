import { expect, test } from 'vitest';
import { keyOf, labelOf, partsOf } from './keys';
import type { KeyPress } from './keys';

const press = (key: string, code: string, held: Partial<KeyPress> = {}): KeyPress => ({
  key, code, ctrlKey: false, altKey: false, shiftKey: false, ...held,
});

test('letters follow what the keyboard prints, and digits follow position', () => {
  expect(keyOf(press('a', 'KeyA'))).toBe('A');
  expect(keyOf(press('a', 'KeyQ')), 'French keyboard').toBe('A');
  expect(keyOf(press('ф', 'KeyA')), 'Russian keyboard').toBe('A');
  expect(keyOf(press('&', 'Digit1')), 'French digits').toBe('1');
  expect(keyOf(press('!', 'Digit1', { shiftKey: true }))).toBe('Shift+1');
});

test('modifiers combine in one order, and count alone', () => {
  expect(keyOf(press('F5', 'F5', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+F5');
  expect(keyOf(press('Alt', 'AltLeft', { altKey: true }))).toBe('Alt');
  expect(keyOf(press('Meta', 'MetaLeft'))).toBe('');
});

test('labels read well', () => {
  expect(labelOf('Ctrl+PageUp')).toBe('Ctrl + Page Up');
  expect(labelOf('NumpadAdd')).toBe('Num Add');
  expect(partsOf('Shift+=')).toEqual(['Shift', '=']);
});
