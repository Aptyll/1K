import { FIELD, headingOf, plotPosition, sideSign } from '@contracts';
import type { BuildingState, DrawItem, GameModule, MatchEvent, Side, UnitState, Vec3 } from '@contracts';
import { BODY, BUILDING, CORE_WEAPON, TOWER_WEAPON, WALL, WEAPON } from './heights';
import nature from './nature';
import { add, distance, towards } from './motion';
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
    const from: Vec3 = [event.fromX, WEAPON[attacker.role], event.fromZ];
    const middle: Vec3 = [event.toX, target ? BODY[target.role] : BUILDING, event.toZ];
    // The rules aim at the middle of a building, but a hit belongs on its wall.
    const to = event.targetId === null ? add(middle, towards(middle, from), Math.min(WALL, distance(middle, from) / 2)) : middle;
    EFFECTS[attacker.side].attacked(player, {
      attacker,
      from,
      to,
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
    showEnd(player, event);
  } else if (event.type === 'building-destroyed') {
    showEnd(player, { type: 'building-destroyed', building: event.building });
  } else if (event.type === 'unit-spawned') {
    EFFECTS[event.unit.side].spawned(player, event.unit);
  } else if (event.type === 'base-hit') {
    EFFECTS[event.side].coreHit?.(player, coreOf(event.side), shieldsOf(event.side));
  } else if (event.type === 'shield-broken') {
    EFFECTS[event.side].coreBlast?.(player, coreOf(event.side), { radius: event.blastRadius, shieldsLeft: event.shieldsLeft });
  }
}

type Destroyed = Extract<MatchEvent, { type: 'unit-died' }> | { type: 'building-destroyed'; building: Readonly<BuildingState> };

/** Where something that a blast destroys stands, and how it looks until then. */
const placeOf = (event: Destroyed): { side: Side; x: number; z: number; body: Omit<DrawItem, 'position'> } => {
  if (event.type === 'unit-died') {
    const { side, x, z, type, dirX, dirZ } = event.unit;
    return { side, x, z, body: { visual: type, heading: headingOf(dirX, dirZ), clip: { name: 'idle', seconds: 0 } } };
  }
  const { side, plot, type, level } = event.building;
  // The bases module draws buildings this way.
  return { side, ...plotPosition(plot), body: { visual: type, heading: headingOf(-sideSign(side), 0), scale: 0.8 + level * 0.1 } };
};

const showEnd = (player: EffectPlayer, event: Destroyed): void =>
  event.type === 'unit-died' ? EFFECTS[event.unit.side].died(player, event.unit) : EFFECTS[event.building.side].buildingLost?.(player, event.building);

/**
 * The rules destroy units and buildings the moment a shield breaks. This keeps one standing until
 * the wave reaches it, and shows its end then. False if none of the blasts in `radii` reaches it.
 */
export function fallInWave(player: EffectPlayer, event: Destroyed, radii: ReadonlyMap<Side, number>): boolean {
  const { side, x, z, body } = placeOf(event);
  const radius = radii.get(enemyOf(side));
  const core = coreOf(enemyOf(side));
  // The rules measure along the lane only.
  if (!radius || Math.abs(x - core.x) >= radius) return false;
  const wait = BLAST.gather + waveArrives(Math.hypot(x - core.x, z - core.z), radius);
  player.play({ life: wait, draw: (_, { solid }) => solid({ ...body, position: [x, 0, z] }) }, { priority: 'event' });
  player.after(wait, () => showEnd(player, event));
  return true;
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
        /** Blasts in this frame that destroy what the other side has nearby, by the side that lost a shield. */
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
          if (event.type === 'unit-died' && fallInWave(player, event, blasts)) continue;
          if (event.type === 'building-destroyed' && fallInWave(player, { type: 'building-destroyed', building: event.building }, blasts)) continue;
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
