import { expect, test } from 'vitest';
import type { GameModule } from '@contracts';
import { collectServices, indexById, loadModules, loadVisuals } from './registry';

test('every module and visual in the repo registers, and every service has one supplier', () => {
  expect(loadModules().size).toBeGreaterThan(0);
  expect(loadVisuals().size).toBeGreaterThan(0);
  expect(() => collectServices(loadModules().values())).not.toThrow();
});

test('an id must match its folder and be unique', () => {
  expect(() => indexById({ '../modules/ui/index.ts': { id: 'hud' } })).toThrow('must match its folder');
  expect(() => indexById({ './a/x/visual.ts': { id: 'x' }, './b/x/visual.ts': { id: 'x' } })).toThrow('defined twice');
  expect(() => indexById({ './a/x/visual.ts': undefined })).toThrow('no default export');
});

test('two suppliers of a service are refused, and so is a missing one', () => {
  const lighting = () => ({ update: () => ({}) as never });
  const modules: GameModule[] = [{ id: 'a', services: { lighting } }, { id: 'b', services: { lighting } }];
  expect(() => collectServices(modules)).toThrow('Both "a" and "b" supply the lighting service');
  expect(() => collectServices([])).toThrow('No module supplies the settings service');
});
