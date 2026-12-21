import type { GameModule } from '@contracts';
import type { LightingPreset } from './preset';
import { resolvePreset } from './resolve';

const DEFAULT_PRESET = 'clear-day';

const files = import.meta.glob<LightingPreset>('./presets/*.ts', { eager: true, import: 'default' });

/** Every look, by file name. */
export const presets: ReadonlyMap<string, LightingPreset> = new Map(
  Object.entries(files).map(([path, preset]) => [path.slice('./presets/'.length, -'.ts'.length), preset]),
);

/** `?light=<id>` shows another look. */
function chosenPreset(): LightingPreset {
  const id = new URLSearchParams(location.search).get('light') ?? DEFAULT_PRESET;
  const preset = presets.get(id);
  if (!preset) throw new Error(`There is no light called "${id}". Choose from: ${[...presets.keys()].join(', ')}`);
  return preset;
}

export default {
  id: 'lighting',
  services: {
    lighting: () => {
      const state = resolvePreset(chosenPreset());
      return { update: () => state };
    },
  },
} satisfies GameModule;
