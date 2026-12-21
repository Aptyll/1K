import { LAND, PLOT_COUNT, isBridge, isHarvesterPlot, plotStrip } from '@contracts';
import type { BuildingState, MatchState, PlayerState, PlotPreview, Role, Side } from '@contracts';
import { TUNING } from './tuning';

export const SIDES = ['robots', 'nature'] as const;
export const enemyOf = (side: Side): Side => (side === 'robots' ? 'nature' : 'robots');
/** The direction a side marches along X. */
export const forwardOf = (side: Side): 1 | -1 => (side === 'robots' ? 1 : -1);

export const landHeld = (state: MatchState, side: Side): number =>
  side === 'robots' ? state.land.border : LAND.strips - state.land.border;
export const stripOwner = (state: MatchState, strip: number): Side => (strip < state.land.border ? 'robots' : 'nature');
/** Strips between a plot and its side's core. */
export const depthOf = (plot: number, side: Side): number =>
  side === 'robots' ? plotStrip(plot) : LAND.strips - 1 - plotStrip(plot);

/** On the strips that never change sides. */
export const isHome = (plot: number, side: Side): boolean => depthOf(plot, side) < LAND.homeStrips;

/** Unit-building plots that touch this one. */
export function neighboursOf(plot: number): number[] {
  if (isHarvesterPlot(plot)) return [];
  const other = plot % LAND.plotsPerStrip === 0 ? plot + 1 : plot - 1;
  return [other, plot - LAND.plotsPerStrip, plot + LAND.plotsPerStrip].filter((p) => p >= 0 && p < PLOT_COUNT);
}

export const linkedNeighbours = (state: MatchState, plot: number, side: Side, role: Role): BuildingState[] =>
  side === 'robots'
    ? neighboursOf(plot).flatMap((p) => state.buildings.filter((b) => b.plot === p && b.side === side && b.role !== role))
    : [];

/** Gold per beat for one level of a harvester, before growth. */
export const harvesterPay = (plot: number, side: Side): number =>
  TUNING.harvesterPay + TUNING.harvesterPayPerStrip * depthOf(plot, side);

export function incomeOf(state: MatchState, player: PlayerState): number {
  let total = TUNING.baseIncome + TUNING.incomePerStrip * landHeld(state, player.side);
  for (const b of state.buildings) {
    if (b.ownerId === player.id && b.role === 'harvester') total += harvesterPay(b.plot, b.side) * b.level * b.strength;
  }
  return Math.round(total);
}

export function previewPlot(state: MatchState, player: PlayerState, role: Role, plot: number): PlotPreview {
  const { side } = player;
  let problem: string | null = null;
  if (!Number.isInteger(plot) || plot < 0 || plot >= PLOT_COUNT) problem = 'Not a plot';
  else if (isBridge(plotStrip(plot))) problem = 'Nothing can be built on the bridge';
  else if (isHarvesterPlot(plot) !== (role === 'harvester')) problem = isHarvesterPlot(plot) ? 'Harvesters only' : 'Unit buildings only';
  else if (stripOwner(state, plotStrip(plot)) !== side) problem = 'Not your land';
  else if (state.buildings.some((b) => b.plot === plot)) problem = 'Plot is taken';
  const fits = problem === null;
  if (fits && player.gold < TUNING.cost[role]) problem = 'Not enough gold';
  const linksTo = linkedNeighbours(state, plot, side, role).map((b) => b.id);
  return {
    problem,
    fits,
    linksTo,
    shielded: isHome(plot, side),
    strength: 1 + linksTo.length * TUNING.linkBonus,
    pay: role === 'harvester' ? harvesterPay(plot, side) : 0,
  };
}
