import type { Role, UnitState, Vec3 } from '@contracts';

/**
 * Linear RGB, from the art guide: violet is working light, such as shots and
 * shields, and amber is hearts and power. Tone mapping pales anything much
 * above 1, so only a hot core goes far beyond it.
 */
export const VIOLET: Vec3 = [0.42, 0.28, 1.5];
export const VIOLET_HOT: Vec3 = [3.4, 3, 5];
export const AMBER: Vec3 = [1.2, 0.36, 0.01];
export const AMBER_HOT: Vec3 = [3.4, 1.9, 0.5];

const SIZES: Record<Role, number> = { runner: 0.7, shooter: 1, harvester: 1, tank: 1.3, giant: 2.4 };
/** 1 for a unit about 2 m tall. */
export const sizeOf = ({ role }: Readonly<UnitState>): number => SIZES[role];
