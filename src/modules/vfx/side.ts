import type { BuildingState, UnitState, Vec3 } from '@contracts';
import { clamp01, easeOut, mix } from './motion';
import type { EffectPlayer } from './player';

/**
 * The rules apply damage at once, so a projectile must land within this many
 * seconds, or its target seems to be hurt by nothing.
 */
export const LONGEST_FLIGHT = 0.45;

/** Every core blast keeps this beat, so that neither side's feels stronger: light gathers, then a wave runs out to the full radius. Seconds. */
export const BLAST = { gather: 0.25, wave: 0.75, from: 2 } as const;

/** How far the wave has run, `age` seconds after it set off. */
export const waveReach = (age: number, radius: number): number => mix(BLAST.from, radius, easeOut(clamp01(age / BLAST.wave)));
/** Seconds after it set off that the wave passes a place this far from the core. */
export const waveArrives = (distance: number, radius: number): number =>
  BLAST.wave * (1 - Math.cbrt(1 - clamp01((distance - BLAST.from) / (radius - BLAST.from))));

/** An attack: `from` and `to` are at the height of the body, not on the ground. */
export interface Attack {
  /** As it is now, so its position may differ from `from`. */
  attacker: Readonly<UnitState>;
  from: Vec3;
  to: Vec3;
  /** Further enemies the attack passes on to, in order. */
  jumps?: readonly Vec3[];
  /** Metres round `to` that are hurt as well, or 0. */
  splash?: number;
}

/** A shot by a building or by the core. */
export interface TowerShot {
  by: 'building' | 'core';
  from: Vec3;
  to: Vec3;
  /** Metres round `to` that are hurt as well, or 0. */
  splash: number;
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
  /** 2, 1, or 0 when the core itself is lost and nothing else is destroyed. The shield on the enemy side breaks first, then the one at the back, then the one on the far side. */
  shieldsLeft: number;
}

/** What each side supplies. An attack covers its flash, its projectile and its impact. */
export interface SideEffects {
  attacked(player: EffectPlayer, attack: Attack): void;
  /** One of this side's buildings, or its core, shot at an attacker. */
  defended?(player: EffectPlayer, shot: TowerShot): void;
  died(player: EffectPlayer, unit: Readonly<UnitState>): void;
  /** One of this side's buildings was destroyed, by units or by a core's blast. */
  buildingLost?(player: EffectPlayer, building: Readonly<BuildingState>): void;
  spawned(player: EffectPlayer, unit: Readonly<UnitState>): void;
  /** A living unit gained `amount` health. Called at most once a second for each unit, with everything since the last call. */
  healed?(player: EffectPlayer, unit: Readonly<UnitState>, amount: number): void;
  /** This side's core lost health while `shields` of its three were up. Called at most four times a second. */
  coreHit?(player: EffectPlayer, core: Core, shields: number): void;
  /** One of this side's three shields broke, and destroyed every attacker near the core. Those die, and buildings fall, as the wave reaches them, see `waveArrives`. */
  coreBlast?(player: EffectPlayer, core: Core, blast: Blast): void;
  /** Extra effects to look at on the preview stage, by name. See stage.ts. */
  previews?: Record<string, (player: EffectPlayer, at: PreviewSpot) => void>;
}

/** Two units facing each other on the preview stage. */
export interface PreviewSpot {
  unit: Readonly<UnitState>;
  enemy: Readonly<UnitState>;
}
