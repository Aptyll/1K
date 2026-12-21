import { FIELD, LAND, PLOT_COUNT, borderX, isBridge, isHarvesterPlot, plotStrip, sideSign } from '@contracts';
import type { BuildOption, BuildingState, DrawItem, Side } from '@contracts';
import { VISIONS, area, averageLab, boundsOf, changedPixels, covered, difference, labAt, separation, shapeDifference, strongestStep, visibleChange } from './pictures';
import type { Lab, Mask, Picture, Vision } from './pictures';
import { either } from './stage';
import type { Box, Placed, Setting, Stage } from './stage';

/**
 * What counts as a pass. These are judgements, tuned so that the examples in
 * controls.ts come out right. Change one only together with those examples.
 */
export const LIMITS = {
  /** Lightness between a unit and the ground around it, of 100. Same as the benchmark scene. */
  gap: 15,
  /** Share of a unit's edge that stands out from the ground. Same as the benchmark scene. */
  outline: 0.7,
  /** Difference between the average colors of a robot and a nature unit, in every kind of color vision. */
  sideColor: 20,
  /** Share of two outlines, at equal height, that differs. */
  shape: 0.25,
  /** Or one is this many times as tall. */
  height: 1.5,
  /** Share of a unit that looks different once it turns around. */
  facing: 0.45,
  /** Color step along the lane at the border, in every kind of color vision. */
  border: 10,
  /** How many metres off that step may be. A strip is 7 m. */
  borderReach: 3,
  /** And how many times stronger than any other step. */
  borderLead: 1.5,
  /** Difference between a border marker and what is behind it, in every kind of color vision. */
  marker: 20,
  /** Spread of lightness within one side's half of the lane. */
  calm: 6,
  /** Share of the lane that can be seen past buildings and scenery. */
  lane: 0.97,
  /** Share of a small unit at the near edge of the lane that can be seen. */
  nearEdge: 0.67,
  /** Share of a unit that must show in a crowd. */
  crowdShown: 0.4,
  /** Share of its edge that must be clear in a crowd. */
  crowdEdge: 0.5,
  /** Share of a crowd that must meet each of these. */
  crowd: 0.9,
} as const;

export interface Finding {
  check: 'Units stand out' | 'Sides differ' | 'Roles differ' | 'Facing shows' | 'Border shows' | 'Lane is calm' | 'Nothing hides the fight' | 'A crowd reads';
  subject: string;
  pass: boolean;
  detail: string;
}
export interface UnitLook {
  visual: string;
  side: Side;
  picture: Picture;
  mask: Mask;
  /** The same unit, walking away from the enemy. */
  turned: Picture;
  heightPx: number;
}

/** One small unit's worth of road, in metres. */
const TILE = 1.5;
/** In a crowd, a unit has this many times its own outline of road to itself. */
const ROAD_PER_UNIT = 2;
const VISIBLE_X = 18;
/** People see one of these. Grayscale is only for judging how units separate from the ground. */
const COLOR_VISIONS = VISIONS.filter((vision) => vision !== 'grayscale');
const everyPixel = ({ width, height }: Picture): Iterable<number> => Array(width * height).keys();
const percent = (share: number): string => `${Math.round(share * 100)}%`;

function boxAround(stage: Stage, x: number, z: number): Box {
  const [px, py] = stage.toPixel(x, 0, z);
  const metre = stage.toPixel(x + 1, 0, z)[0] - px;
  const { width, height } = stage.size;
  const left = Math.max(0, Math.round(px - metre * 4));
  const top = Math.max(0, Math.round(py - metre * 5.5));
  return { left, top, width: Math.min(width - left, Math.round(metre * 8)), height: Math.min(height - top, Math.round(metre * 8.5)) };
}

/** Where units are looked at, in metres from the border. Far enough apart to never touch in the picture. */
const SPOTS = [6, 14];
interface Spot {
  visual: string;
  side: Side;
  /** Metres from the border. */
  from: number;
}

/** Several units at once, because every picture takes about a second without a graphics card. */
function lookAt(stage: Stage, group: readonly Spot[], ground: 'own' | 'enemy'): { looks: UnitLook[]; turnedMasks: Mask[] } {
  const spots = group.map(({ visual, side, from }) => {
    const x = sideSign(side) * (ground === 'own' ? from : -from);
    return { visual, side, x, box: boxAround(stage, x, 0) };
  });
  const isOne = (item: DrawItem) => group.some(({ visual }) => visual === item.visual);
  const setting = (turned: number): Setting => ({ units: spots.map(({ visual, side, x }) => ({ visual, side, x, z: 0, turned })) });
  const whole = [stage.picture(setting(0)), stage.picture(setting(180))] as const;
  const masks = [stage.mask(setting(0), isOne), stage.mask(setting(180), isOne)] as const;
  const looks = spots.map(({ visual, side, box }): UnitLook => {
    const mask = cropMask(masks[0], box);
    const bounds = boundsOf(mask);
    if (!bounds) throw new Error(`"${visual}" does not show on the lane`);
    return { visual, side, mask, picture: crop(whole[0], box), turned: crop(whole[1], box), heightPx: bounds.bottom - bounds.top + 1 };
  });
  return { looks, turnedMasks: spots.map(({ box }) => cropMask(masks[1], box)) };
}

/** Every unit is looked at on its own ground and on the enemy's. */
export function checkUnits(stage: Stage, units: ReadonlyMap<string, Side>): { findings: Finding[]; looks: UnitLook[] } {
  const findings: Finding[] = [];
  const looks: UnitLook[] = [];
  const places = { robots: 0, nature: 0 };
  const groups: Spot[][] = [];
  for (const [visual, side] of units) {
    const place = places[side]++;
    (groups[Math.floor(place / SPOTS.length)] ??= []).push({ visual, side, from: SPOTS[place % SPOTS.length]! });
  }
  for (const group of groups) {
    const own = lookAt(stage, group, 'own');
    looks.push(...own.looks);
    for (const [place, seen] of [['own', own.looks], ['enemy', lookAt(stage, group, 'enemy').looks]] as const) {
      for (const { visual, picture, mask } of seen) {
        const { gap, outline } = separation(picture, mask);
        findings.push({
          check: 'Units stand out',
          subject: `${visual} on ${place} ground`,
          pass: gap >= LIMITS.gap && outline >= LIMITS.outline,
          detail: `lightness gap ${gap.toFixed(0)} (needs ${LIMITS.gap}), edge ${percent(outline)} clear (needs ${percent(LIMITS.outline)})`,
        });
      }
    }
    own.looks.forEach(({ visual, picture, turned, mask }, k) => {
      const change = visibleChange(picture, turned, either(mask, own.turnedMasks[k]!));
      findings.push({
        check: 'Facing shows',
        subject: visual,
        pass: change >= LIMITS.facing,
        detail: `${percent(change)} of it changes when it turns around (needs ${percent(LIMITS.facing)})`,
      });
    });
  }

  for (const robot of looks.filter(({ side }) => side === 'robots')) {
    for (const plant of looks.filter(({ side }) => side === 'nature')) {
      const average = ({ picture, mask }: UnitLook, vision: Vision): Lab => averageLab(picture, covered(mask), vision)!;
      const gaps = COLOR_VISIONS.map((vision) => ({ vision, gap: difference(average(robot, vision), average(plant, vision)) }));
      const worst = gaps.reduce((a, b) => (b.gap < a.gap ? b : a));
      findings.push({
        check: 'Sides differ',
        subject: `${robot.visual} and ${plant.visual}`,
        pass: worst.gap >= LIMITS.sideColor,
        detail: `closest in ${worst.vision}: ${worst.gap.toFixed(0)} apart (needs ${LIMITS.sideColor})`,
      });
    }
  }

  looks.forEach((first, i) => {
    for (const second of looks.slice(i + 1)) {
      if (first.side !== second.side) continue;
      const shape = shapeDifference(first.mask, second.mask);
      const ratio = Math.max(first.heightPx, second.heightPx) / Math.min(first.heightPx, second.heightPx);
      findings.push({
        check: 'Roles differ',
        subject: `${first.visual} and ${second.visual}`,
        pass: shape >= LIMITS.shape || ratio >= LIMITS.height,
        detail: `outlines ${percent(shape)} different (needs ${percent(LIMITS.shape)}), or height ${ratio.toFixed(1)}x (needs ${LIMITS.height}x)`,
      });
    }
  });
  return { findings, looks };
}

/** Looks at the empty lane, in squares the size of a small unit. The border may show there or by its markers. */
export function checkGround(stage: Stage): Finding[] {
  const picture = stage.picture({});
  const columns: Picture[][] = [];
  for (let x = -VISIBLE_X; x < VISIBLE_X; x += TILE / 2) {
    const column: Picture[] = [];
    for (let z = -FIELD.laneHalfWidth; z < FIELD.laneHalfWidth; z += TILE) {
      const [left, top] = stage.toPixel(x, 0, z).map(Math.round) as [number, number];
      const right = Math.round(stage.toPixel(x + TILE / 2, 0, z)[0]);
      const bottom = Math.round(stage.toPixel(x, 0, z + TILE)[1]);
      column.push(crop(picture, { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) }));
    }
    columns.push(column);
  }
  const findings: Finding[] = [];
  const middle = columns.length / 2;
  for (const vision of COLOR_VISIONS) {
    const row = columns.map((column) => {
      const labs = column.map((tile) => averageLab(tile, everyPixel(tile), vision)!);
      const mean = (c: 0 | 1 | 2) => labs.reduce((sum, lab) => sum + lab[c], 0) / labs.length;
      return [mean(0), mean(1), mean(2)] as const;
    });
    const step = strongestStep(row, 4);
    const at = (step.index - middle) * (TILE / 2);
    const needs = LIMITS.border;
    findings.push({
      check: 'Border shows',
      subject: `in ${vision}`,
      pass: step.size >= needs && Math.abs(at) <= LIMITS.borderReach && step.size >= step.next * LIMITS.borderLead,
      detail: `strongest step ${step.size.toFixed(0)} (needs ${needs}) at x = ${at.toFixed(1)} m (border is 0), next strongest ${step.next.toFixed(0)}`,
    });
  }
  // The border itself may be as loud as it likes.
  const halves = { robots: columns.slice(0, middle - 4), nature: columns.slice(middle + 4) };
  for (const [side, half] of Object.entries(halves)) {
    const values = half.flat().map((tile) => averageLab(tile, everyPixel(tile))![0]);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const spread = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
    findings.push({
      check: 'Lane is calm',
      subject: `${side} half`,
      pass: spread <= LIMITS.calm,
      detail: `lightness varies by ${spread.toFixed(1)} (at most ${LIMITS.calm})`,
    });
  }
  return findings;
}

/** With every plot in use, looks at what is left of the lane and of small units at its near edge. */
export function checkHiding(stage: Stage, setting: Setting, looks: readonly UnitLook[], laneProbe: string): Finding[] {
  const probe: DrawItem = { visual: laneProbe, position: [0, 0, 0] };
  const isProbe = (item: DrawItem) => item === probe || item.visual === laneProbe;
  const laneSetting = { ...setting, extras: [...(setting.extras ?? []), probe] };
  const lane = area(stage.mask(laneSetting, isProbe)) / area(stage.mask(laneSetting, isProbe, true));
  const findings: Finding[] = [
    {
      check: 'Nothing hides the fight',
      subject: 'the lane',
      pass: lane >= LIMITS.lane,
      detail: `${percent(lane)} of it can be seen (needs ${percent(LIMITS.lane)})`,
    },
  ];
  // The shortest unit of each side is the first to disappear. They take turns along the edge.
  const shortest = (['robots', 'nature'] as const).flatMap((side) => looks.filter((unit) => unit.side === side).sort((a, b) => a.heightPx - b.heightPx).slice(0, 1));
  const spacing = 3;
  const row: Placed[] = [];
  for (let x = -VISIBLE_X; x <= VISIBLE_X; x += spacing) {
    const { visual, side } = shortest[row.length % shortest.length]!;
    row.push({ visual, side, x, z: FIELD.laneHalfWidth - 0.7 });
  }
  const isOne = (item: DrawItem) => shortest.some(({ visual }) => visual === item.visual);
  const seen = stage.mask({ ...setting, units: row }, isOne);
  const whole = stage.mask({ ...setting, units: row }, isOne, true);
  const shares = row.map(({ x, z }) => {
    const left = stage.toPixel(x - spacing / 2, 0, z)[0];
    const right = stage.toPixel(x + spacing / 2, 0, z)[0];
    const count = (mask: Mask) => mask.data.reduce((sum, value, i) => sum + (i % mask.width >= left && i % mask.width < right ? value : 0), 0);
    return count(seen) / Math.max(1, count(whole));
  });
  for (const { visual } of shortest) {
    const worst = Math.min(...shares.filter((_, i) => row[i]!.visual === visual));
    findings.push({
      check: 'Nothing hides the fight',
      subject: `${visual} at the near edge`,
      pass: worst >= LIMITS.nearEdge,
      detail: `worst spot shows ${percent(worst)} of it (needs ${percent(LIMITS.nearEdge)})`,
    });
  }
  return findings;
}

/** What a crowded fight leaves of each unit. */
export function checkCrowd(stage: Stage, looks: readonly UnitLook[], perSide: number): { findings: Finding[]; units: Placed[] } {
  const metre = (x: number, z: number) => stage.toPixel(x + 1, 0, z)[0] - stage.toPixel(x, 0, z)[0];
  const units = crowd(looks, perSide, 1 / metre(0, 0), (visual) => {
    const option = stage.buildOptions.find(({ spawns }) => spawns === visual);
    return option ? option.count / option.everyBeats : 1;
  });
  const picture = stage.picture({ units });
  const owner = stage.owners({ units });
  const lookOf = new Map(looks.map((unit) => [unit.visual, unit]));
  const { width } = picture;

  const pixels: number[][] = units.map(() => []);
  owner.forEach((unit, i) => {
    if (unit) pixels[unit - 1]?.push(i);
  });
  const shown = units.map(({ visual, x, z }, u) => {
    const scale = metre(x, z) / metre(0, 0);
    return pixels[u]!.length / (area(lookOf.get(visual)!.mask) * scale ** 2);
  });
  // An edge is clear where the picture changes across it, whatever is on the other side.
  const clear = pixels.map((own, u) => {
    let [edge, seen] = [0, 0];
    for (const i of own) {
      for (const [step, out] of [[1, 4], [-1, -4], [width, 4 * width], [-width, -4 * width]] as const) {
        if (owner[i + step] === u + 1 || owner[i + out] === u + 1 || owner[i + out] === undefined) continue;
        edge++;
        if (difference(labAt(picture, i), labAt(picture, i + out)) > 15) seen++;
      }
    }
    return seen / Math.max(1, edge);
  });
  const averages = COLOR_VISIONS.map((vision) => {
    const mean = (side: Side) => {
      const own = looks.filter((unit) => unit.side === side).map((unit) => averageLab(unit.picture, covered(unit.mask), vision)!);
      const sum = (c: 0 | 1 | 2) => own.reduce((total, value) => total + value[c], 0) / own.length;
      return [sum(0), sum(1), sum(2)] as const;
    };
    return { vision, robots: mean('robots'), nature: mean('nature') };
  });
  const rightSide = averages.map(({ vision, robots, nature }) => {
    const right = units.filter(({ side }, u) => {
      const seen = averageLab(picture, pixels[u]!, vision);
      return seen !== null && difference(seen, robots) < difference(seen, nature) === (side === 'robots');
    }).length;
    return { vision, share: right / units.length };
  });
  const share = (test: (u: number) => boolean) => units.filter((_, u) => test(u)).length / units.length;
  const seen = share((u) => shown[u]! >= LIMITS.crowdShown);
  const edges = share((u) => clear[u]! >= LIMITS.crowdEdge);
  const worst = rightSide.reduce((a, b) => (b.share < a.share ? b : a));
  const finding = (subject: string, value: number, detail: string): Finding => ({
    check: 'A crowd reads', subject: `${units.length} units on screen, ${subject}`, pass: value >= LIMITS.crowd, detail: `${percent(value)} ${detail} (needs ${percent(LIMITS.crowd)})`,
  });
  const findings = [
    finding('not buried', seen, `show at least ${percent(LIMITS.crowdShown)} of themselves`),
    finding('separate', edges, `have ${percent(LIMITS.crowdEdge)} or more of their edge clear of what is behind and beside them`),
    finding('sides', worst.share, `have the color of their own side, at worst in ${worst.vision}`),
  ];
  return { findings, units };
}

/** Strips that robots hold: even, and two strips lost or won, where the border is on a bank and not on the bridge. */
const BORDERS = [LAND.strips / 2 - 2, LAND.strips / 2, LAND.strips / 2 + 2];
/** Far enough away to take the markers out of the picture. */
const AWAY = 4;

/**
 * Whether something that stands at the border shows while both armies fight
 * around it. It compares two pictures that differ only in where the border is,
 * so it needs no list of markers.
 */
export function checkMarkers(stage: Stage, setting: Setting, looks: readonly UnitLook[], units: readonly Placed[], borders = BORDERS): { findings: Finding[]; pictures: Picture[] } {
  const needs = Math.min(...looks.map(({ mask }) => area(mask)));
  const pictures: Picture[] = [];
  const findings = borders.map((border): Finding => {
    const middle = borderX(border);
    const fight = { ...setting, units: units.map((unit) => ({ ...unit, x: unit.x + middle })) };
    const picture = stage.picture({ ...fight, border });
    pictures.push(picture);
    const away = stage.picture({ ...fight, border: border + (middle > 0 ? -AWAY : AWAY) });
    const changed = changedPixels(picture, away, COLOR_VISIONS, LIMITS.marker);
    const edges = [-1, 1].flatMap((end) => [-1, 1].map((side) => stage.toPixel(middle + end * LIMITS.borderReach, 0, side * FIELD.laneHalfWidth)[0]));
    const [left, right] = [Math.min(...edges), Math.max(...edges)];
    let near = 0;
    for (const pixel of covered(changed)) if (pixel % picture.width >= left && pixel % picture.width <= right) near++;
    const elsewhere = (area(changed) - near) / (picture.width - (right - left));
    const lead = near / (right - left) / Math.max(elsewhere, 1e-6);
    return {
      check: 'Border shows',
      subject: `by its markers in a fight at x = ${middle}`,
      pass: near >= needs && lead >= LIMITS.borderLead,
      detail: `${near} pixels show within ${LIMITS.borderReach} m (needs ${needs}, the smallest unit)${lead < LIMITS.borderLead ? ', but as much changes elsewhere' : ''}`,
    };
  });
  return { findings, pictures };
}

/** The border has to show on the ground or by its markers. Not both. */
export function eitherBorder(ground: readonly Finding[], markers: readonly Finding[]): Finding[] {
  const shows = ground.filter(({ check }) => check === 'Border shows');
  const rest = ground.filter(({ check }) => check !== 'Border shows');
  const passes = (findings: readonly Finding[]) => findings.every(({ pass }) => pass);
  if (passes(markers)) return [...markers, ...rest];
  return passes(shows) ? [...ground] : [...shows, ...markers, ...rest];
}

export function cropMask(mask: Mask, box: Box): Mask {
  const data = new Uint8Array(box.width * box.height);
  for (let y = 0; y < box.height; y++) {
    const from = (box.top + y) * mask.width + box.left;
    data.set(mask.data.subarray(from, from + box.width), y * box.width);
  }
  return { width: box.width, height: box.height, data };
}

export function crop(picture: Picture, box: Box): Picture {
  const data = new Uint8ClampedArray(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    const from = ((box.top + y) * picture.width + box.left) * 4;
    data.set(picture.data.subarray(from, from + box.width * 4), y * box.width * 4);
  }
  return { width: box.width, height: box.height, data };
}

const plotsOf = (side: Side): number[] =>
  Array.from({ length: PLOT_COUNT }, (_, plot) => plot).filter((plot) => {
    const strip = plotStrip(plot);
    return !isBridge(strip) && strip < LAND.strips / 2 === (side === 'robots');
  });

/** Every plot in use: harvesters by the camera, and the other buildings in turn beyond the lane. */
export function fullPlots(options: readonly BuildOption[]): BuildingState[] {
  return (['robots', 'nature'] as const).flatMap((side) => {
    const harvesters = options.filter((option) => option.side === side && option.role === 'harvester');
    const others = options.filter((option) => option.side === side && option.role !== 'harvester');
    return plotsOf(side).flatMap((plot, i): BuildingState[] => {
      const suited = isHarvesterPlot(plot) ? harvesters : others;
      const option = suited[i % Math.max(1, suited.length)];
      if (!option) return [];
      const { building: type, role } = option;
      const building: Partial<BuildingState> = {
        id: 1000 + plot, type, role, side, ownerId: side, plot, hp: 100, maxHp: 100, level: 1,
        rally: null, links: [], growth: 0, strength: 1, upgradeCost: null, sellValue: 0,
      };
      return [building as BuildingState];
    });
  });
}

/** Where buildings by the camera stand. */
export const nearPlots = (): number[] => [...plotsOf('robots'), ...plotsOf('nature')].filter(isHarvesterPlot);

/**
 * Two armies that have run into each other, up to 3 m past the border. Always
 * the same, evenly spread but not in rows. Each unit gets road in proportion to
 * how much of the picture it fills, so big units stand further apart,
 * and fewer of them fit on the screen.
 */
export function crowd(looks: readonly UnitLook[], perSide: number, metresPerPixel: number, shareOf: (visual: string) => number): Placed[] {
  return (['robots', 'nature'] as const).flatMap((side) => {
    const types = looks.filter((unit) => unit.side === side);
    if (types.length === 0) return [];
    // As many of each as the rules send out. Spreading the picks evenly keeps the types from lining up.
    const total = types.reduce((sum, { visual }) => sum + shareOf(visual), 0);
    const pick = (at: number): UnitLook => {
      let left = at * total;
      return types.find(({ visual }) => (left -= shareOf(visual)) < 0) ?? types[0]!;
    };
    let depth = -3;
    const placed: Placed[] = [];
    for (let i = 0; i < perSide; i++) {
      const { visual, mask } = pick((i * 0.754878) % 1);
      const step = (area(mask) * metresPerPixel ** 2 * ROAD_PER_UNIT) / (FIELD.laneHalfWidth * 2);
      depth += step;
      if (depth > VISIBLE_X) break;
      const across = (0.5 + i * 0.618034 + (side === 'robots' ? 0 : 0.3)) % 1;
      placed.push({ visual, side, x: sideSign(side) * (depth - step / 2), z: (across * 2 - 1) * (FIELD.laneHalfWidth - 0.7) });
    }
    return placed;
  });
}
