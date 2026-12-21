import { sideSign } from '@contracts';
import type { Role, Side } from '@contracts';

/** Where attacks leave from and arrive at, in metres above the ground, for units of the agreed sizes. */
export const WEAPON: Record<Role, number> = { runner: 0.6, harvester: 1, shooter: 1.3, tank: 1.1, giant: 3.5 };
export const BODY: Record<Role, number> = { runner: 0.6, harvester: 1, shooter: 1, tank: 1.1, giant: 2.6 };
/** Where units hit a building or a core. */
export const BUILDING = 1.8;
/** From the middle of a building or a core to its wall. */
export const WALL = 2;
export const TOWER_WEAPON = 3.2;
export const CORE_WEAPON = 3.02;

/** The way the bases module turns a building. Change both together. */
export const buildingHeading = (side: Side): number => -sideSign(side) * 0.35;
