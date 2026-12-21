import type { BuildOption, Role, Side } from '@contracts';
import { BEATEN_BY, ROLES, TUNING, UNIT_ROLES } from './tuning';

const PREFIX: Record<Side, string> = { robots: 'robot', nature: 'nature' };
const PLACE: Record<Side, string> = { robots: 'foundry', nature: 'grove' };
const NAMES: Record<Role, string> = { tank: 'Tank', runner: 'Runner', shooter: 'Shooter', giant: 'Giant', harvester: 'Harvester' };
const DESCRIPTIONS: Record<Role, string> = {
  tank: 'Holds the front.',
  runner: 'A fast, cheap crowd.',
  shooter: 'Hits several enemies from behind.',
  giant: 'Slow and huge. Breaks buildings.',
  harvester: 'Earns gold every wave, and more the further it is from your core.',
};

/** Such as robot-tank, and nature-tank-grove for the building that sends it. */
export const unitType = (side: Side, role: Role): string => `${PREFIX[side]}-${role}`;
export const buildingType = (side: Side, role: Role): string =>
  role === 'harvester' ? `${PREFIX[side]}-harvester` : `${PREFIX[side]}-${role}-${PLACE[side]}`;

export const createBuildOptions = (): BuildOption[] =>
  (['robots', 'nature'] as const).flatMap((side) =>
    ROLES.map((role) => ({
      building: buildingType(side, role),
      name: NAMES[role],
      side,
      role,
      cost: TUNING.cost[role],
      spawns: role === 'harvester' ? null : unitType(side, role),
      count: role === 'harvester' ? 0 : TUNING.units[side][role].count,
      everyBeats: role === 'harvester' ? 1 : TUNING.units[side][role].every,
      elite: role === 'harvester' ? null : { count: TUNING.units[side][role].count * (TUNING.maxLevel - 1), power: TUNING.elitePower },
      description: DESCRIPTIONS[role],
      beats: UNIT_ROLES.find((other) => BEATEN_BY[other] === role) ?? null,
      losesTo: role === 'harvester' ? null : BEATEN_BY[role],
      maxLevel: TUNING.maxLevel,
    })),
  );
