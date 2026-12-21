import type { Settings, SettingsSection, SettingsStore } from '@contracts';

const STORAGE_KEY = 'settings';

export const DEFAULTS: Settings = {
  graphics: { resolution: 1, frameLimit: 0, brightness: 1, showFrameRate: false },
  audio: { master: 0.8, music: 0.6, effects: 0.8, interface: 0.7, muteInBackground: true },
  controls: {
    edgeScroll: true, edgeScrollSpeed: 1, keyScrollSpeed: 1, dragSpeed: 1, zoomSpeed: 1, invertDrag: false, keys: {},
  },
  gameplay: { healthBars: 'damaged', orderMarkers: true, sideRings: true, matchClock: true },
  interface: { scale: 1, markerColors: 'green-red', cursorSize: 'normal', highContrast: false, reduceMotion: false },
};

/** Allowed values. Anything saved that does not fit falls back to the default. */
const RANGES: Record<string, readonly [min: number, max: number]> = {
  resolution: [0.5, 1], frameLimit: [0, 240], brightness: [0.6, 1.4], scale: [0.8, 1.5],
  master: [0, 1], music: [0, 1], effects: [0, 1], interface: [0, 1],
  edgeScrollSpeed: [0.2, 3], keyScrollSpeed: [0.2, 3], dragSpeed: [0.2, 3], zoomSpeed: [0.2, 3],
};
const CHOICES: Record<string, readonly string[]> = {
  healthBars: ['selected', 'damaged', 'always'],
  markerColors: ['green-red', 'blue-orange', 'white-magenta'],
  cursorSize: ['normal', 'large', 'huge'],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isAllowed(name: string, value: unknown, fallback: unknown): boolean {
  if (typeof value !== typeof fallback) return false;
  if (typeof value === 'number') {
    const [min, max] = RANGES[name]!;
    return value >= min && value <= max;
  }
  if (typeof value === 'string') return CHOICES[name]!.includes(value);
  if (name === 'keys') {
    return isRecord(value) && Object.values(value).every((keys) => Array.isArray(keys) && keys.every((key) => typeof key === 'string'));
  }
  return true;
}

/** Fills in what a saved file lacks, and drops what this version does not know. */
export function repair(saved: unknown): Settings {
  const result = structuredClone(DEFAULTS) as unknown as Record<string, Record<string, unknown>>;
  if (!isRecord(saved)) return result as unknown as Settings;
  for (const [section, values] of Object.entries(result)) {
    const found = saved[section];
    if (!isRecord(found)) continue;
    for (const name of Object.keys(values)) {
      if (isAllowed(name, found[name], values[name])) values[name] = found[name];
    }
  }
  return result as unknown as Settings;
}

function load(storage: () => Storage): Settings {
  try {
    return repair(JSON.parse(storage().getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return repair(null);
  }
}

/** `storage` is a function, because merely asking a browser for a storage that it blocks throws an error. */
export function createStore(storage: () => Storage): SettingsStore {
  let current = load(storage);
  const listeners = new Set<(settings: Settings) => void>();

  function update(section: SettingsSection, values: object): void {
    current = { ...current, [section]: values };
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (error) {
      // A full or blocked storage must not stop the change from working now.
      console.warn('Settings could not be saved', error);
    }
    for (const listener of listeners) listener(current);
  }

  return {
    get current() {
      return current;
    },
    defaults: DEFAULTS,
    change: (section, patch) => update(section, { ...current[section], ...patch }),
    reset: (section) => update(section, structuredClone(DEFAULTS[section])),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
