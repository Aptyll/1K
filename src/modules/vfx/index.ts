import type { GameModule, MatchEvent, Side, Vec3 } from '@contracts';
import nature from './nature';
import { createPlayer } from './player';
import type { EffectPlayer } from './player';
import robots from './robots';
import type { SideEffects } from './side';
import { createStage } from './stage';

const EFFECTS: Record<Side, SideEffects> = { robots, nature };
/** Attacks leave and arrive at this height, until units say how tall they are. */
const BODY = 1;
/** Seconds over which small gains in health are added up, so that slow healing does not start an effect every tick. */
const HEAL_EVERY = 1;

/** Hands an event to the side that caused it. */
export function showEvent(player: EffectPlayer, event: MatchEvent, unitOf: (id: number) => { side: Side; type: string } | undefined): void {
  if (event.type === 'unit-attacked') {
    const attacker = unitOf(event.unitId);
    if (!attacker) return;
    const from: Vec3 = [event.fromX, BODY, event.fromZ];
    const to: Vec3 = [event.toX, BODY, event.toZ];
    EFFECTS[attacker.side].attacked(player, { attackerId: event.unitId, attackerType: attacker.type, from, to });
  } else if (event.type === 'unit-died') {
    EFFECTS[event.unit.side].died(player, event.unit);
  } else if (event.type === 'unit-spawned') {
    EFFECTS[event.unit.side].spawned(player, event.unit);
  }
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
    return {
      matchStarted() {
        player.clear();
        health.clear();
      },
      frame({ time, dt, units, events }) {
        // A unit can attack and die in the same tick, so look among the dead as well.
        const known = new Map<number, { side: Side; type: string }>(units.map(({ state }) => [state.id, state]));
        for (const event of events) if (event.type === 'unit-died') known.set(event.unit.id, event.unit);
        for (const event of events) showEvent(player, event, (id) => known.get(id));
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
