import type { BuildOption, BuildingState, MatchState, PlayerState, PlotPreview, Role, Side, UnitState } from '@contracts';
import type { ActionIcon } from './icons';

/** What the panel shows, with nothing about how it looks. Every number comes from the rules. */

export interface Shortfall {
  gold: number;
  /** Waves until income covers it, or null if it never will. */
  waves: number | null;
}

/** What is missing to pay for something, or null if nothing is. */
export function shortfall(player: Pick<PlayerState, 'gold' | 'income'>, cost: number): Shortfall | null {
  const gold = Math.ceil(cost - player.gold);
  if (gold <= 0) return null;
  return { gold, waves: player.income > 0 ? Math.ceil(gold / player.income) : null };
}

export function describeShortfall({ gold, waves }: Shortfall): string {
  const wait = waves === null ? '' : waves === 1 ? ', which the next wave brings' : `, about ${waves} waves away`;
  return `${gold} more gold needed${wait}`;
}

export const waveText = (everyBeats: number): string => (everyBeats === 1 ? 'every wave' : `every ${everyBeats} waves`);
export const percent = (strength: number): string => `+${Math.round((strength - 1) * 100)}%`;

export function listOf(names: readonly string[]): string {
  const unique = [...new Set(names)];
  return unique.length < 2 ? (unique[0] ?? '') : `${unique.slice(0, -1).join(', ')} and ${unique.at(-1)}`;
}

/** Looks up what the rules call things. */
export class Catalog {
  constructor(readonly options: readonly BuildOption[]) {}

  building = (type: string): BuildOption | undefined => this.options.find((option) => option.building === type);
  unit = (type: string): BuildOption | undefined => this.options.find((option) => option.spawns === type);
  role = (side: Side, role: Role | null): BuildOption | undefined =>
    this.options.find((option) => option.side === side && option.role === role);
  ofSide = (side: Side): BuildOption[] => this.options.filter((option) => option.side === side);
}

export interface Group {
  type: string;
  name: string;
  side: Side;
  role: Role;
  ids: number[];
  active: boolean;
}

export interface Action {
  id: ActionIcon;
  label: string;
  /** Gold it costs (negative) or gives back (positive), or null. */
  gold: number | null;
  disabled: boolean;
  /** Longer explanation, for the tooltip. */
  help: string;
}

export interface SelectionView {
  title: string;
  side: Side;
  role: Role;
  /** Whose it is, if not the local player's. */
  ownerId: string | null;
  hp: number;
  maxHp: number;
  /** Whether the enemy can break it. Only for a single building. */
  safety: string | null;
  /** Buildings only. */
  level: number | null;
  maxLevel: number;
  lines: string[];
  /** Filled when more than one thing is selected. */
  groups: Group[];
  actions: Action[];
}

const ORDER_TEXT: Record<UnitState['order'], string> = {
  march: 'Marching on the enemy core',
  move: 'Moving',
  guard: 'Standing guard',
  hold: 'Holding position',
  focus: 'Attacking one enemy',
};

const UNIT_ACTIONS: readonly Action[] = [
  { id: 'attack-move', label: 'Attack', help: 'Go to a point and fight everything on the way' },
  { id: 'move', label: 'Move', help: 'Go to a point without fighting' },
  { id: 'hold', label: 'Hold', help: 'Stay here, and fight only what comes in range' },
  { id: 'stop', label: 'Stop', help: 'Stop here and guard this spot' },
].map((action) => ({ ...action, id: action.id as ActionIcon, gold: null, disabled: false }));

/** Everything else the selection needs to know about the match. */
export interface Context {
  match: Readonly<MatchState>;
  catalog: Catalog;
  localPlayerId: string;
  /** The highlighted type of a mixed selection. */
  subgroup: string | null;
  preview(building: string, plot: number): PlotPreview;
}

/** Strength raises a harvester's pay, and the health and damage of the units from any other building. */
const strengthText = (role: Role, strength: number): string =>
  `${percent(strength)} ${role === 'harvester' ? 'gold' : 'health and damage'}`;

/** Whether the enemy can break a building is the main choice when placing it. */
const safetyText = (shielded: boolean): string => (shielded ? 'Protected by the core' : 'Can be destroyed');

function bonusLine(building: BuildingState, { match, catalog }: Context): string | null {
  const bonus = strengthText(building.role, building.strength);
  if (building.side === 'nature') {
    if (building.growth === 0) return 'Sapling. Grows stronger with time';
    return `${building.growth === 1 ? 'Grown' : 'Ancient'}: ${bonus}`;
  }
  if (building.role === 'harvester') return null;
  const linked = match.buildings.filter(({ id }) => building.links.includes(id));
  if (!linked.length) return 'No links. Put a different kind next to it';
  return `Linked to ${listOf(linked.map(({ type }) => catalog.building(type)?.name ?? type))}: ${bonus}`;
}

function buildingLines(building: BuildingState, context: Context): string[] {
  const option = context.catalog.building(building.type);
  if (!option) return [];
  const own = building.ownerId === context.localPlayerId;
  const lines: (string | null)[] = [];
  if (option.spawns) lines.push(`Sends ${option.count * building.level} ${waveText(option.everyBeats)}`);
  else if (own) {
    const pay = context.preview(building.type, building.plot).pay * building.level * building.strength;
    lines.push(`+${Math.round(pay)} gold every wave`);
  }
  lines.push(bonusLine(building, context));
  if (own && option.spawns) lines.push(building.rally ? 'Units gather at the flag' : 'Right click to set a gathering point');
  return lines.filter((line) => line !== null);
}

function buildingActions(buildings: readonly BuildingState[], context: Context): Action[] {
  const player = context.match.players.find(({ id }) => id === context.localPlayerId);
  const costs = buildings.map(({ upgradeCost }) => upgradeCost).filter((cost) => cost !== null);
  const total = costs.reduce((sum, cost) => sum + cost, 0);
  const refund = buildings.reduce((sum, { sellValue }) => sum + sellValue, 0);
  const short = player && costs.length ? shortfall(player, Math.min(...costs)) : null;
  const [first] = buildings;
  const option = first && context.catalog.building(first.type);
  let help = 'Raises every selected building one level, as far as your gold goes';
  if (!costs.length) help = 'Already at the highest level';
  else if (short) help = describeShortfall(short);
  else if (buildings.length === 1 && first && option) {
    help = option.spawns
      ? `Level ${first.level + 1}: sends ${option.count * (first.level + 1)} ${waveText(option.everyBeats)}`
      : `Level ${first.level + 1}: ${first.level + 1} times the gold of level 1`;
  }
  return [
    {
      id: 'upgrade', label: costs.length ? 'Upgrade' : 'Top level', gold: costs.length ? -total : null,
      disabled: !costs.length || short !== null, help,
    },
    { id: 'sell', label: 'Sell', gold: refund, disabled: false, help: 'Removes it and frees the plot' },
  ];
}

const single = { safety: null, level: null, maxLevel: 0, groups: [] as Group[] };

export function describeSelection(ids: readonly number[], context: Context): SelectionView | null {
  const { match, catalog, localPlayerId, subgroup } = context;
  const chosen = new Set(ids);
  const units = match.units.filter(({ id }) => chosen.has(id));
  const buildings = match.buildings.filter(({ id }) => chosen.has(id));
  const all: (UnitState | BuildingState)[] = [...units, ...buildings];
  const first = all.find(({ type }) => type === subgroup) ?? all[0];
  if (!first) return null;

  const own = all.every(({ ownerId }) => ownerId === localPlayerId);
  const nameOf = (type: string) => (catalog.unit(type) ?? catalog.building(type))?.name ?? type;
  const common = {
    side: first.side,
    role: first.role,
    ownerId: first.ownerId === localPlayerId ? null : first.ownerId,
    hp: all.reduce((sum, { hp }) => sum + Math.max(0, hp), 0),
    maxHp: all.reduce((sum, { maxHp }) => sum + maxHp, 0),
    // Units come first in a mixed selection, as their orders are the urgent ones.
    actions: !own ? [] : units.length ? [...UNIT_ACTIONS] : buildingActions(buildings, context),
  };

  if (all.length > 1) {
    const groups = [...new Set(all.map(({ type }) => type))].sort().map((type): Group => {
      const members = all.filter((each) => each.type === type);
      const { side, role } = members[0]!;
      return { type, name: nameOf(type), side, role, ids: members.map(({ id }) => id), active: type === subgroup };
    });
    const kind = !buildings.length ? 'units' : !units.length ? 'buildings' : 'selected';
    return { ...single, ...common, title: `${all.length} ${kind}`, lines: [], groups };
  }

  if ('plot' in first) {
    return {
      ...single, ...common, title: nameOf(first.type), level: first.level,
      maxLevel: catalog.building(first.type)?.maxLevel ?? first.level, lines: buildingLines(first, context),
      safety: safetyText(first.shielded),
    };
  }
  const option = catalog.unit(first.type);
  const against = [
    option?.beats && `Beats ${catalog.role(first.side, option.beats)?.name}`,
    option?.losesTo && `Falls to ${catalog.role(first.side, option.losesTo)?.name}`,
  ].filter(Boolean);
  const order = first.order === 'march' && first.goal ? 'Attacking on the way to a point' : ORDER_TEXT[first.order];
  return { ...single, ...common, title: nameOf(first.type), lines: [against.join('. '), own ? order : ''].filter(Boolean) };
}

export interface PlotNote {
  /** What it gives, or why it cannot stand here. */
  text: string | null;
  tone: 'good' | 'bad';
  /** Null for a plot that cannot take the building. */
  safety: { text: string; shielded: boolean } | null;
}

/** What to say about the plot under the pointer while placing a building. */
export function describePlot(option: BuildOption, preview: PlotPreview, context: Pick<Context, 'match' | 'catalog' | 'localPlayerId'>): PlotNote {
  if (!preview.fits) return { text: preview.problem ?? 'Cannot build here', tone: 'bad', safety: null };
  const safety = { text: safetyText(preview.shielded), shielded: preview.shielded };
  const player = context.match.players.find(({ id }) => id === context.localPlayerId);
  const short = player && shortfall(player, option.cost);
  const problem = short ? describeShortfall(short) : preview.problem;
  return problem ? { text: problem, tone: 'bad', safety } : { text: gainText(option, preview, context), tone: 'good', safety };
}

function gainText(option: BuildOption, preview: PlotPreview, { match, catalog }: Pick<Context, 'match' | 'catalog'>): string | null {
  if (option.role === 'harvester') {
    const waves = preview.pay > 0 ? Math.ceil(option.cost / preview.pay) : null;
    return `+${preview.pay} gold every wave${waves ? `, paid back in ${waves} waves` : ''}`;
  }
  const names = match.buildings.filter(({ id }) => preview.linksTo.includes(id)).map(({ type }) => catalog.building(type)?.name ?? type);
  return names.length ? `Links with ${listOf(names)}: ${strengthText(option.role, preview.strength)}` : null;
}
