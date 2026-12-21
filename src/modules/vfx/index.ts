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
    let health = new Map<number, number>();
    return {
      matchStarted() {
        player.clear();
        health.clear();
      },
      frame({ dt, units, events }) {
        // A unit can attack and die in the same tick, so look among the dead as well.
        const known = new Map<number, { side: Side; type: string }>(units.map(({ state }) => [state.id, state]));
        for (const event of events) if (event.type === 'unit-died') known.set(event.unit.id, event.unit);
        for (const event of events) showEvent(player, event, (id) => known.get(id));
        // The rules do not announce healing, so compare with the last frame.
        for (const { state } of units) {
          const gained = state.hp - (health.get(state.id) ?? state.hp);
          if (gained > 0) EFFECTS[state.side].healed?.(player, state, gained);
        }
        health = new Map(units.map(({ state }) => [state.id, state.hp]));
        player.frame(dt, units);
      },
    };
  },
} satisfies GameModule;
