import { MATERIAL_NAMES } from '@contracts';
import { expect, test } from 'vitest';
import { indexOf, isTransparent, shaderConstants } from './looks';
import looks from './looks.wgsl?raw';

test('a look is found by its Blender name, and any other name is standard', () => {
  expect(MATERIAL_NAMES[indexOf('pearl-shell.001')]).toBe('pearl-shell');
  expect(indexOf('ivory')).toBe(0);
  expect(MATERIAL_NAMES[0]).toBe('standard');
});

test('only the light shield is see-through', () => {
  expect(MATERIAL_NAMES.filter((_, index) => isTransparent(index))).toEqual(['light-shield']);
});

test('the shader draws every look on the list', () => {
  const constants = [...shaderConstants().matchAll(/const (\w+) =/g)].map((match) => match[1]!);
  expect(constants).toHaveLength(MATERIAL_NAMES.length);
  for (const name of constants.slice(1)) expect(looks).toContain(`case ${name}:`);
});
