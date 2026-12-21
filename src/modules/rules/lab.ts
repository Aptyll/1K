import type { Side } from '@contracts';
import { LAND } from '@contracts';
import { createSimulation } from './simulation';
import type { BotStyle } from './tuning';

/** Computer matches and equal-money duels, for tools/balance.mjs. */
export { TUNING, UNIT_ROLES } from './tuning';
export { createSimulation } from './simulation';
export { duel, measureTick } from './duel';

export function playMatch(robots: BotStyle, nature: BotStyle, seed: number) {
  const simulation = createSimulation(
    {
      seed,
      players: [
        { id: 'r', name: 'R', side: 'robots', control: 'bot' },
        { id: 'n', name: 'N', side: 'nature', control: 'bot' },
      ],
    },
    { r: robots, n: nature },
  );
  const { state } = simulation;
  const result = { winner: '' as Side | 'draw' | '', reason: '', minutes: 0, leadChanges: 0, peakUnits: 0, comeback: false, shields: 0, firstBreak: 0, firstBreakLost: false };
  const furthestBehind = { robots: 0, nature: 0 };
  let leader = 0;
  let brokeFirst: Side | null = null;
  while (!state.winner) {
    for (const event of simulation.step([])) {
      if (event.type === 'match-won') result.reason = event.reason;
      if (event.type === 'shield-broken' && !brokeFirst) {
        brokeFirst = event.side;
        result.firstBreak = state.tick / 1200;
      }
    }
    const lead = state.land.border - LAND.strips / 2;
    if (lead !== 0 && Math.sign(lead) !== leader) {
      if (leader !== 0) result.leadChanges++;
      leader = Math.sign(lead);
    }
    furthestBehind.robots = Math.max(furthestBehind.robots, -lead);
    furthestBehind.nature = Math.max(furthestBehind.nature, lead);
    result.peakUnits = Math.max(result.peakUnits, state.units.length);
  }
  result.winner = state.winner;
  result.firstBreakLost = brokeFirst !== null && brokeFirst !== state.winner;
  result.minutes = state.tick / 1200;
  result.comeback = state.winner !== 'draw' && furthestBehind[state.winner] >= 3;
  result.shields = state.winner === 'draw' ? 0 : state.bases[state.winner].shields;
  return result;
}
