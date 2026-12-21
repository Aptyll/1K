import type { UnitState, Vec3 } from '@contracts';
import type { EffectPlayer } from './player';

/**
 * The rules apply damage at once, so a projectile must land within this many
 * seconds, or its target seems to be hurt by nothing.
 */
export const LONGEST_FLIGHT = 0.45;

/** An attack: `from` and `to` are at the height of the body, not on the ground. */
export interface Attack {
  /** As it is now, so its position may differ from `from`. */
  attacker: Readonly<UnitState>;
  from: Vec3;
  to: Vec3;
  /** Further enemies the attack passes on to, in order. The rules do not report these yet. */
  jumps?: readonly Vec3[];
}

/** A side's main base, on the ground. */
export interface Core {
  x: number;
  z: number;
  /** +1 when the enemy is towards +X, or -1. */
  towardsEnemy: 1 | -1;
}

export interface Blast {
  /** Metres. */
  radius: number;
  /** 2, 1 or 0. The shield on the enemy side breaks first, then the one at the back, then the one on the far side. */
  shieldsLeft: number;
}

/** What each side supplies. An attack covers its flash, its projectile and its impact. */
export interface SideEffects {
  attacked(player: EffectPlayer, attack: Attack): void;
  died(player: EffectPlayer, unit: Readonly<UnitState>): void;
  spawned(player: EffectPlayer, unit: Readonly<UnitState>): void;
  /** A living unit gained `amount` health. Called at most once a second for each unit, with everything since the last call. */
  healed?(player: EffectPlayer, unit: Readonly<UnitState>, amount: number): void;
  /** This side's core lost health. Called at most four times a second. */
  coreHit?(player: EffectPlayer, core: Core): void;
  /** One of this side's three shields broke, and destroyed every attacker near the core. The rules do not report this yet. */
  coreBlast?(player: EffectPlayer, core: Core, blast: Blast): void;
  /** Extra effects to look at on the preview stage, by name. See stage.ts. */
  previews?: Record<string, (player: EffectPlayer, at: PreviewSpot) => void>;
}

/** Two units facing each other on the preview stage. */
export interface PreviewSpot {
  unit: Readonly<UnitState>;
  enemy: Readonly<UnitState>;
}
