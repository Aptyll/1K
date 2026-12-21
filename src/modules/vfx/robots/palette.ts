import type { UnitState, Vec3 } from '@contracts';

/**
 * Linear RGB, from the art guide: violet is working light, such as shots and
 * shields, and amber is hearts and power. Tone mapping pales anything much
 * above 1, so only a hot core goes far beyond it.
 */
export const VIOLET: Vec3 = [0.42, 0.28, 1.5];
export const VIOLET_HOT: Vec3 = [3.4, 3, 5];
export const AMBER: Vec3 = [1.2, 0.36, 0.01];
export const AMBER_HOT: Vec3 = [3.4, 1.9, 0.5];

/** 1 for a light unit, up to 2.4 for a giant. A stand-in until visuals say how big they are. */
export const sizeOf = ({ maxHp }: Readonly<UnitState>): number => Math.min(2.4, Math.max(1, Math.sqrt(maxHp / 60)));
