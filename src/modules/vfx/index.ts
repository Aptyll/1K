import { FIELD, blastDelay, headingOf, plotPosition, sideSign } from '@contracts';
import type { BuildingState, DrawItem, GameModule, MatchEvent, Side, UnitState, Vec3 } from '@contracts';
import { BODY, BUILDING, CORE_WEAPON, TOWER_WEAPON, WALL, WEAPON } from './heights';
import nature from './nature';
import { add, distance, towards } from './motion';
import { createPlayer } from './player';
import type { EffectPlayer } from './player';
import robots from './robots';
import type { Core, SideEffects } from './side';
import { createStage } from './stage';

export const EFFECTS: Record<Side, SideEffects> = { robots, nature };
/** Seconds over which small gains in health are added up, so that slow healing does not start an effect every tick. */
const HEAL_EVERY = 1;
/** Seconds between flashes of a core's shield, however many units attack it. */
const CORE_HIT_EVERY = 0.25;
/** Seconds between gleams on a protected building. */
const GLEAM_EVERY = 3.5;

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
    EFFECTS[event.unit.side].died(player, event.unit);
  } else if (event.type === 'building-destroyed') {
    EFFECTS[event.building.side].buildingLost?.(player, event.building);
  } else if (event.type === 'unit-spawned') {
    EFFECTS[event.unit.side].spawned(player, event.unit);
  } else if (event.type === 'base-hit') {
    EFFECTS[event.side].coreHit?.(player, coreOf(event.side), shieldsOf(event.side));
  } else if (event.type === 'shield-broken') {
    EFFECTS[event.side].coreBlast?.(player, coreOf(event.side), { radius: event.blastRadius, shieldsLeft: event.shieldsLeft });
  }
}

/** Keeps a building standing until the wave reaches it, the way the bases module draws it. Units are kept by the animation module. */
function holdBuilding(player: EffectPlayer, { side, plot, type, level }: Readonly<BuildingState>, seconds: number): void {
  const { x, z } = plotPosition(plot);
  const item: DrawItem = { visual: type, position: [x, 0, z], heading: headingOf(-sideSign(side), 0), scale: 0.8 + level * 0.1 };
  player.play({ life: seconds, draw: (_, { solid }) => solid(item) }, { priority: 'event' });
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
        for (const event of events) if (event.type === 'unit-died') known.set(event.unit.id, event.unit);
        for (const event of events) {
          if (event.type === 'base-hit') {
            if (time - coreHitAt[event.side] < CORE_HIT_EVERY) continue;
            coreHitAt[event.side] = time;
          }
          const show = () => showEvent(player, event, (id) => known.get(id), (side) => match.bases[side].shields);
          let delay = 0;
          if (event.type === 'unit-died') delay = blastDelay(events, event.unit.side, event.unit.x, event.unit.z);
          if (event.type === 'building-destroyed') {
            const { x, z } = plotPosition(event.building.plot);
            delay = blastDelay(events, event.building.side, x, z);
            if (delay > 0) holdBuilding(player, event.building, delay);
          }
          if (delay > 0) player.after(delay, show);
          else show();
        }
        for (const building of match.buildings) {
          // Neighbours gleam one after another.
          const turn = (at: number) => Math.floor(at / GLEAM_EVERY - building.plot * 0.13);
          if (building.shielded && turn(time) !== turn(time - dt)) EFFECTS[building.side].protects?.(player, building);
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
