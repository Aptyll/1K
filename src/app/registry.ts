import type { GameModule, ServiceFactories, VisualDef } from '@contracts';

/**
 * Finds modules and visuals by their place in the folder tree, so that adding
 * one never means editing a shared list.
 */
const moduleFiles = import.meta.glob<GameModule>('../modules/*/index.ts', { eager: true, import: 'default' });
const visualFiles = import.meta.glob<VisualDef>('../modules/*/content/*/visual.ts', { eager: true, import: 'default' });

const folderOf = (path: string): string => path.split('/').at(-2) ?? '';

/** Checks that each id matches its folder and is used only once. */
export function indexById<T extends { id: string }>(files: Record<string, T | undefined>): Map<string, T> {
  const byId = new Map<string, T>();
  for (const [path, entry] of Object.entries(files)) {
    if (!entry) throw new Error(`${path} has no default export`);
    if (entry.id !== folderOf(path)) throw new Error(`${path} has id "${entry.id}", which must match its folder`);
    if (byId.has(entry.id)) throw new Error(`"${entry.id}" is defined twice; the second is ${path}`);
    byId.set(entry.id, entry);
  }
  return byId;
}

/** Merges the services of every module. Each service needs exactly one supplier. */
export function collectServices(modules: Iterable<GameModule>): ServiceFactories {
  const found: Partial<ServiceFactories> = {};
  const supplier = new Map<string, string>();
  for (const { id, services = {} } of modules) {
    for (const name of Object.keys(services)) {
      const other = supplier.get(name);
      if (other) throw new Error(`Both "${other}" and "${id}" supply the ${name} service`);
      supplier.set(name, id);
    }
    Object.assign(found, services);
  }
  for (const name of ['settings', 'controls', 'materials', 'renderer', 'camera', 'lighting', 'audio', 'simulation'] as const) {
    if (!found[name]) throw new Error(`No module supplies the ${name} service`);
  }
  return found as ServiceFactories;
}

export const loadModules = (): Map<string, GameModule> => indexById(moduleFiles);
export const loadVisuals = (): Map<string, VisualDef> => indexById(visualFiles);
