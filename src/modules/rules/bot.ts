import { FIELD, LAND, PLOT_COUNT, TICKS_PER_SECOND, borderX } from '@contracts';
import type { Command, MatchState, Role } from '@contracts';
import { buildingType } from './catalog';
import { depthOf, forwardOf, landHeld, linkedNeighbours, previewPlot } from './land';
import { BEATEN_BY, TUNING, UNIT_ROLES } from './tuning';
import type { BotStyle, UnitRole } from './tuning';

/** A computer player. It reads the match and sends the same commands as a person. */
export interface Bot {
  think(state: MatchState): Command[];
}

export function createBot({ id: playerId, side }: { id: string; side: 'robots' | 'nature' }, style: BotStyle, random: () => number): Bot {
  let wish: Role | null = null;
  const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;

  function choose(state: MatchState): Role {
    const mine = state.buildings.filter((b) => b.ownerId === playerId);
    const levels = (harvesters: boolean) => mine.reduce((sum, b) => sum + (harvesters === (b.role === 'harvester') ? b.level : 0), 0);
    const fighters = levels(false);
    if (fighters > levels(true) && levels(true) < style.harvesters) return 'harvester';
    if (style.only) return style.only;
    if (fighters < 2) return pick(['runner', 'tank', 'shooter'] as const);
    // A higher level sends more units, so it counts more often.
    const enemies = state.buildings.flatMap((b) => (b.side !== side && b.role !== 'harvester' ? Array<typeof b>(b.level).fill(b) : []));
    if (enemies.length > 0 && random() < style.counter) return BEATEN_BY[pick(enemies).role as UnitRole];
    return pick(UNIT_ROLES);
  }

  /** Shooters hit a crowd at once, and a giant wastes its blow on one of a crowd. */
  function wantsElite(state: MatchState): boolean {
    if (style.elite !== undefined) return style.elite === 1;
    const levels = (role: Role) => state.buildings.reduce((sum, b) => sum + (b.side !== side && b.role === role ? b.level : 0), 0);
    return levels('shooter') > levels('giant');
  }

  /** Builds on the best free plot, or upgrades when there is none worth having. */
  function place(state: MatchState, role: Role): Command | null {
    const player = state.players.find(({ id }) => id === playerId)!;
    const front = landHeld(state, side) - 1;
    const want = Math.max(0, front * (0.2 + 0.8 * style.forward) - 1);
    let best: { plot: number; score: number } | null = null;
    for (let plot = 0; plot < PLOT_COUNT; plot++) {
      if (previewPlot(state, player, role, plot).problem) continue;
      const score = linkedNeighbours(state, plot, side, role).length * 1.2 - Math.abs(depthOf(plot, side) - want) + random() * 0.6;
      if (!best || score > best.score) best = { plot, score };
    }
    const upgradable = state.buildings.filter((b) => b.ownerId === playerId && b.role === role && b.level < TUNING.maxLevel);
    if (upgradable.length > 0 && (!best || best.score < -2.5 || random() < 0.35)) {
      const { id, level } = upgradable.reduce((a, b) => (b.strength > a.strength ? b : a));
      const elite = level === TUNING.maxLevel - 1 && wantsElite(state);
      return { type: 'upgrade', playerId, buildingId: id, ...(elite && { elite }) };
    }
    return best && { type: 'build', playerId, building: buildingType(side, role), plot: best.plot };
  }

  return {
    think(state) {
      // One look a second.
      if (state.tick % TICKS_PER_SECOND !== 0) return [];
      const commands: Command[] = [];
      if (style.gatherBeats > 0) {
        const beat = Math.floor(state.tick / state.beat.everyTicks);
        const unitIds = state.units.filter((unit) => unit.ownerId === playerId).map(({ id }) => id);
        if (beat % (style.gatherBeats + 1) === 0) commands.push({ type: 'order', playerId, unitIds, order: 'attack' });
        else {
          const x = borderX(state.land.border) - forwardOf(side) * LAND.stripWidth * 0.6;
          const loose = state.units.filter((unit) => unit.ownerId === playerId && unit.order === 'march').map(({ id }) => id);
          if (loose.length > 0) commands.push({ type: 'order', playerId, unitIds: loose, order: 'attack', x, z: (random() - 0.5) * FIELD.laneHalfWidth });
        }
      }
      if (random() < style.mistakes) return commands;
      const player = state.players.find(({ id }) => id === playerId)!;
      wish ??= choose(state);
      if (player.gold < TUNING.cost[wish]) return commands;
      const command = place(state, wish);
      wish = null;
      return command ? [...commands, command] : commands;
    },
  };
}
