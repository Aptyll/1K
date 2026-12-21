import type { GameModule, SettingsStore } from '@contracts';
import { followSettings } from './page';
import { createStore } from './store';

function createSettings(): SettingsStore {
  const settings = createStore(localStorage);
  followSettings(settings);
  return settings;
}

export default { id: 'settings', services: { settings: createSettings } } satisfies GameModule;
