import type { Vec3 } from '@contracts';

/**
 * Linear RGB. The art guide allows robots one glow colour, amber.
 * Tone mapping pales anything much above 1, so only the hot core goes there.
 */
export const HOT: Vec3 = [3.2, 2, 0.6];
export const AMBER: Vec3 = [1.1, 0.36, 0.01];
export const EMBER: Vec3 = [0.8, 0.12, 0.005];
export const SMOKE: Vec3 = [0.03, 0.033, 0.04];
