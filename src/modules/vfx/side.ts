import type { UnitState, Vec3 } from '@contracts';
import type { EffectPlayer } from './player';

/**
 * The rules apply damage at once, so a projectile must land within this many
 * seconds, or its target seems to be hurt by nothing.
 */
export const LONGEST_FLIGHT = 0.45;

/** An attack: `from` and `to` are at the height of the body, not on the ground. */
export interface Attack {
  attackerId: number;
  attackerType: string;
  from: Vec3;
  to: Vec3;
}

/** What each side supplies. An attack covers its flash, its projectile and its impact. */
export interface SideEffects {
  attacked(player: EffectPlayer, attack: Attack): void;
  died(player: EffectPlayer, unit: Readonly<UnitState>): void;
  spawned(player: EffectPlayer, unit: Readonly<UnitState>): void;
  /** A living unit gained `amount` health. Called at most once a second for each unit, with everything since the last call. */
  healed?(player: EffectPlayer, unit: Readonly<UnitState>, amount: number): void;
  /** Extra effects to look at on the preview stage, by name. See stage.ts. */
  previews?: Record<string, (player: EffectPlayer, at: PreviewSpot) => void>;
}

/** Two units facing each other on the preview stage. */
export interface PreviewSpot {
  unit: Readonly<UnitState>;
  enemy: Readonly<UnitState>;
}
