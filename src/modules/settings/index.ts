import type { GameModule, SettingsStore } from '@contracts';
import { createFrameRate } from './frame-rate';
import { createMenu } from './menu';
import { followSettings } from './page';
import './settings.css';
import { createStore } from './store';

function createSettings(): SettingsStore {
  const settings = createStore(() => localStorage);
  followSettings(settings);
  return settings;
}

export default {
  id: 'settings',
  services: { settings: createSettings },
  start(game) {
    const layer = game.overlay('settings');
    const menu = createMenu(game, layer);
    const updateFrameRate = createFrameRate(layer);
    return {
      matchStarted: menu.matchChanged,
      frame({ dt, events }) {
        updateFrameRate(dt, game.settings.current.graphics.showFrameRate);
        if (events.some(({ type }) => type === 'match-won')) menu.matchChanged();
      },
    };
  },
} satisfies GameModule;
