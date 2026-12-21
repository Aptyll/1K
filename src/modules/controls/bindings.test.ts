import { expect, test } from 'vitest';
import type { ActionId, Settings, SettingsStore } from '@contracts';
import { ACTIONS, buildingActions } from './actions';
import { Bindings } from './bindings';

function create() {
  const controls = { keys: {} } as Settings['controls'];
  const settings = {
    current: { controls },
    change: (_section: string, patch: object) => void Object.assign(controls, patch),
  } as unknown as SettingsStore;
  const bindings = new Bindings(settings);
  bindings.actions = ACTIONS;
  return { bindings, controls };
}

/** Noah's rule: these are the keys strategy players already know, and they do not change. */
const STANDARD: Record<string, ActionId> = {
  A: 'attack-move', S: 'stop', H: 'hold', M: 'move', P: 'patrol', B: 'build-menu',
  F1: 'idle-worker', F2: 'select-army', Tab: 'next-subgroup', 'Shift+Tab': 'previous-subgroup',
  1: 'group-select-1', 0: 'group-select-10', 'Ctrl+1': 'group-set-1', 'Shift+1': 'group-add-1', 'Alt+1': 'group-move-1',
  ArrowLeft: 'camera-left', ArrowUp: 'camera-up', PageUp: 'camera-zoom-in', PageDown: 'camera-zoom-out',
  Space: 'camera-alert', Backspace: 'camera-base', F5: 'camera-go-1', 'Ctrl+F5': 'camera-save-1',
  F10: 'menu', Enter: 'chat', Alt: 'health-bars',
};

test('the default keys are the standard ones', () => {
  const { bindings } = create();
  for (const [key, id] of Object.entries(STANDARD)) expect(bindings.find(key, ['game']), key).toBe(id);
});

test('no two actions in a context share a default key', () => {
  const seen = new Set<string>();
  for (const { context, defaultKeys } of ACTIONS) {
    for (const key of defaultKeys) {
      expect(seen, `${context} ${key}`).not.toContain(`${context} ${key}`);
      seen.add(`${context} ${key}`);
    }
  }
});

test('Shift queues, so an unused Shift key means the plain one', () => {
  const { bindings } = create();
  expect(bindings.find('Shift+A', ['game'])).toBe('attack-move');
  expect(bindings.find('Shift+1', ['game'])).toBe('group-add-1');
  expect(bindings.find('Ctrl+A', ['game'])).toBeNull();
});

test('a more specific context wins', () => {
  const { bindings } = create();
  expect(bindings.find('Delete', ['building', 'game'])).toBe('sell');
  expect(bindings.find('Delete', ['game'])).toBe('camera-rotate-right');
});

test('binding takes the key from the action that had it, and resetting gives it back', () => {
  const { bindings, controls } = create();
  expect(bindings.bind('attack-move', 0, 'S')).toEqual(['stop']);
  expect(bindings.keysOf('stop')).toEqual([]);
  expect(bindings.find('A', ['game'])).toBeNull();

  bindings.reset('stop');
  expect(bindings.keysOf('stop')).toEqual(['S']);
  expect(bindings.keysOf('attack-move')).toEqual([]);

  bindings.reset();
  expect(controls.keys).toEqual({});
  expect(bindings.keysOf('attack-move')).toEqual(['A']);
});

test('an action can have two keys, and the same key only once', () => {
  const { bindings } = create();
  bindings.bind('menu', 1, 'G');
  expect(bindings.keysOf('menu')).toEqual(['F10', 'G']);
  bindings.bind('menu', 0, 'G');
  expect(bindings.keysOf('menu')).toEqual(['G']);
  bindings.bind('menu', 0, null);
  expect(bindings.keysOf('menu')).toEqual([]);
});

test('each building of a side gets its own letter', () => {
  const actions = buildingActions([
    { building: 'a', name: 'Foundry', side: 'robots' },
    { building: 'b', name: 'Forge', side: 'robots' },
    { building: 'c', name: 'Fern', side: 'nature' },
  ]);
  expect(actions.map(({ defaultKeys }) => defaultKeys[0])).toEqual(['F', 'O', 'F']);
});
