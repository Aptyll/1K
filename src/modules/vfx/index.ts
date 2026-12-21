import { FIELD, headingOf, plotPosition, sideSign } from '@contracts';
import type { GameModule, MatchEvent, Side, UnitState, Vec3 } from '@contracts';
import { BODY, BUILDING, CORE_WEAPON, TOWER_WEAPON, WEAPON } from './heights';
import nature from './nature';
import { createPlayer } from './player';
import type { EffectPlayer } from './player';
import robots from './robots';
import { BLAST, waveArrives } from './side';
import type { Core, SideEffects } from './side';
import { createStage } from './stage';

export const EFFECTS: Record<Side, SideEffects> = { robots, nature };
/** Seconds over which small gains in health are added up, so that slow healing does not start an effect every tick. */
const HEAL_EVERY = 1;
/** Seconds between flashes of a core's shield, however many units attack it. */
const CORE_HIT_EVERY = 0.25;

const enemyOf = (side: Side): Side => (side === 'robots' ? 'nature' : 'robots');
const coreOf = (side: Side): Core => ({ x: sideSign(side) * FIELD.baseX, z: 0, towardsEnemy: side === 'robots' ? 1 : -1 });

/** Hands an event to the side that caused it. `shieldsOf` counts the shields that a core has up. */
export function showEvent(player: EffectPlayer, event: MatchEvent, unitOf: (id: number) => Readonly<UnitState> | undefined, shieldsOf: (side: Side) => number): void {
  if (event.type === 'unit-attacked') {
    const attacker = unitOf(event.unitId);
    if (!attacker) return;
    const target = event.targetId === null ? undefined : unitOf(event.targetId);
    const height = target ? BODY[target.role] : BUILDING;
    EFFECTS[attacker.side].attacked(player, {
      attacker,
      from: [event.fromX, WEAPON[attacker.role], event.fromZ],
      to: [event.toX, height, event.toZ],
      jumps: event.chain.map(({ x, z }): Vec3 => [x, BODY.shooter, z]),
      splash: event.splash,
    });
  } else if (event.type === 'building-attacked') {
    const { x, z } = plotPosition(event.building.plot);
    EFFECTS[event.building.side].defended?.(player, { by: 'building', from: [x, TOWER_WEAPON, z], to: [event.toX, BODY.shooter, event.toZ], splash: 0 });
  } else if (event.type === 'base-attacked') {
    const { x, z } = coreOf(event.side);
    EFFECTS[event.side].defended?.(player, { by: 'core', from: [x, CORE_WEAPON, z], to: [event.toX, BODY.shooter, event.toZ], splash: event.splash });
  } else if (event.type === 'unit-died') {
    EFFECTS[event.unit.side].died(player, event.unit);
  } else if (event.type === 'unit-spawned') {
    EFFECTS[event.unit.side].spawned(player, event.unit);
  } else if (event.type === 'base-hit') {
    EFFECTS[event.side].coreHit?.(player, coreOf(event.side), shieldsOf(event.side));
  } else if (event.type === 'shield-broken') {
    EFFECTS[event.side].coreBlast?.(player, coreOf(event.side), { radius: event.blastRadius, shieldsLeft: event.shieldsLeft });
  }
}

/** The rules destroy attackers the moment a shield breaks. Keeps this one standing until the wave reaches it, and shows its death then. */
export function dieInWave(player: EffectPlayer, unit: Readonly<UnitState>, side: Side, radius: number): void {
  const core = coreOf(side);
  const wait = BLAST.gather + waveArrives(Math.hypot(unit.x - core.x, unit.z - core.z), radius);
  const heading = headingOf(unit.dirX, unit.dirZ);
  player.play({ life: wait, draw: (_, { solid }) => solid({ visual: unit.type, position: [unit.x, 0, unit.z], heading, clip: { name: 'idle', seconds: 0 } }) }, { priority: 'event' });
  player.after(wait, () => EFFECTS[unit.side].died(player, unit));
}

/** Shows what happens in a match as short effects. */
export default {
  id: 'vfx',
  start(game) {
    const stage = createStage(game, EFFECTS);
    if (stage) return stage;
    const player = createPlayer(game.scene);
    /** Health when last seen, health gained since the last heal was shown, and when that was. */
    let health = new Map<number, { hp: number; gained: number; shownAt: number }>();
    const coreHitAt: Record<Side, number> = { robots: -Infinity, nature: -Infinity };
    return {
      matchStarted() {
        player.clear();
        health.clear();
      },
      frame({ time, dt, match, units, events }) {
        // A unit can attack and die in the same tick, so look among the dead as well.
        const known = new Map<number, Readonly<UnitState>>(units.map(({ state }) => [state.id, state]));
        /** Blasts in this frame that destroy the other side's units, by the side that lost a shield. */
        const blasts = new Map<Side, number>();
        for (const event of events) {
          if (event.type === 'unit-died') known.set(event.unit.id, event.unit);
          if (event.type === 'shield-broken' && event.shieldsLeft > 0) blasts.set(event.side, event.blastRadius);
        }
        for (const event of events) {
          if (event.type === 'base-hit') {
            if (time - coreHitAt[event.side] < CORE_HIT_EVERY) continue;
            coreHitAt[event.side] = time;
          }
          if (event.type === 'unit-died') {
            const { unit } = event;
            const by = enemyOf(unit.side);
            const radius = blasts.get(by);
            if (radius && Math.abs(unit.x - coreOf(by).x) < radius) {
              dieInWave(player, unit, by, radius);
              continue;
            }
          }
          showEvent(player, event, (id) => known.get(id), (side) => match.bases[side].shields);
        }
        // The rules do not announce healing, so compare with the last frame.
        health = new Map(units.map(({ state }) => {
          const last = health.get(state.id) ?? { hp: state.hp, gained: 0, shownAt: -Infinity };
          const gained = last.gained + Math.max(0, state.hp - last.hp);
          if (gained === 0 || time - last.shownAt < HEAL_EVERY) return [state.id, { hp: state.hp, gained, shownAt: last.shownAt }];
          EFFECTS[state.side].healed?.(player, state, gained);
          return [state.id, { hp: state.hp, gained: 0, shownAt: time }];
        }));
        player.frame(dt, units);
      },
    };
  },
} satisfies GameModule;
