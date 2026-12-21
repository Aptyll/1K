export interface UnitStats {
  id: string;
  name: string;
  hp: number;
  damage: number;
  /** Metres. */
  range: number;
  /** Metres per second. */
  speed: number;
  /** Seconds between attacks. */
  attackEvery: number;
}

export interface BuildingStats {
  id: string;
  name: string;
  side: 'robots' | 'nature';
  cost: number;
  /** Id of the unit it spawns. */
  spawns: string;
  /** Seconds between spawns. */
  spawnEvery: number;
}

const byId = <T extends { id: string }>(files: Record<string, T>): ReadonlyMap<string, T> =>
  // Sorted, so that every machine builds the same list.
  new Map(Object.values(files).sort((a, b) => (a.id < b.id ? -1 : 1)).map((stats) => [stats.id, stats]));

/** One file per unit and per building, found automatically. */
export const UNITS = byId(import.meta.glob<UnitStats>('./content/units/*.ts', { eager: true, import: 'default' }));
export const BUILDINGS = byId(import.meta.glob<BuildingStats>('./content/buildings/*.ts', { eager: true, import: 'default' }));
