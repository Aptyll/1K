import { FIELD, LAND, borderX, plotPosition } from '@contracts';
import type { DrawItem, Side } from '@contracts';
import { loadVisuals } from '../../src/app/registry';
import { checkCrowd, checkGround, checkHiding, checkMarkers, checkUnits, eitherBorder, fullPlots, nearPlots } from './checks';
import type { Finding, UnitLook } from './checks';
import { CONTROLS, LANE_PROBE, blockVisual } from './controls';
import type { Control } from './controls';
import { withVision } from './pictures';
import type { Mask, Picture, Vision } from './pictures';
import { Stage } from './stage';
import type { Setting } from './stage';

export interface Options {
  /** Models to test before they are in the game, by id. */
  models: Record<string, string>;
  /** Units to test. Without it, every unit that a match can have. */
  units?: string[];
  /** Fill the near plots with plain blocks this tall in place of real buildings. */
  nearBlocks?: number;
  crowdSize: number;
}
export interface Report {
  findings: Finding[];
  /** PNG or JPEG data addresses, by file name. */
  images: Record<string, string>;
}

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const sideOf = (id: string): Side | null => (id.startsWith('robot-') ? 'robots' : id.startsWith('nature-') ? 'nature' : null);

function plainBlocks(): DrawItem[] {
  return nearPlots().map((plot) => {
    const { x, z } = plotPosition(plot);
    return { visual: 'field-block', position: [x, 0, z] };
  });
}

async function testGame({ models, units: wanted, nearBlocks, crowdSize }: Options): Promise<Report> {
  const visuals = loadVisuals();
  for (const [id, model] of Object.entries(models)) visuals.set(id, { id, kind: visuals.get(id)?.kind ?? 'unit', model });
  for (const extra of [LANE_PROBE, blockVisual(nearBlocks ?? 1)]) visuals.set(extra.id, extra);

  const stage = await Stage.create(canvas, visuals);
  const units = new Map<string, Side>();
  for (const id of wanted ?? stage.buildOptions.flatMap(({ spawns }) => spawns ?? [])) {
    const side = sideOf(id);
    if (!side || visuals.get(id)?.kind !== 'unit') throw new Error(`"${id}" is not a unit of either side`);
    units.set(id, side);
  }
  const { findings, looks } = checkUnits(stage, units);
  const buildings = fullPlots(stage.buildOptions);
  const settled: Setting = nearBlocks
    ? { buildings: buildings.filter(({ role }) => role !== 'harvester'), extras: plainBlocks() }
    : { buildings };
  findings.push(...checkHiding(stage, settled, looks, LANE_PROBE.id));
  const crowd = checkCrowd(stage, looks, crowdSize / 2);
  const markers = checkMarkers(stage, settled, looks, crowd.units);
  findings.push(...eitherBorder(checkGround(stage), markers.findings), ...crowd.findings);

  const scene = { ...settled, units: crowd.units };
  const picture = stage.picture(scene);
  const masks = {
    robots: stage.mask(scene, (item) => units.get(item.visual) === 'robots'),
    nature: stage.mask(scene, (item) => units.get(item.visual) === 'nature'),
  };
  return {
    findings,
    images: {
      'game.png': toCanvas(picture).toDataURL('image/png'),
      'views.jpg': viewsSheet(toCanvas(picture), masks).toDataURL('image/jpeg', 0.92),
      'border.jpg': borderSheet(markers.pictures).toDataURL('image/jpeg', 0.92),
      'units.png': unitsSheet(looks).toDataURL('image/png'),
    },
  };
}

async function testControl({ visuals: own, units, statics, nearBlocks, marker }: Control): Promise<{ findings: Finding[]; image: string }> {
  const visuals = new Map([...loadVisuals()].map(([id, visual]) => [id, visual]));
  for (const visual of [...own, LANE_PROBE, blockVisual(nearBlocks || 1)]) visuals.set(visual.id, visual);
  const stage = await Stage.create(canvas, visuals, ['animation', 'lighting', 'rendering', 'camera']);
  stage.addStatic(statics);
  if (marker) {
    stage.addInstance({
      frame({ match }) {
        for (const side of [-1, 1]) {
          // Tall behind the fight and low in front of it.
          stage.draw({ visual: marker, position: [borderX(match.land.border), 0, side * (FIELD.laneHalfWidth + 0.5)], scale: side < 0 ? 2.5 : 1 });
        }
      },
    });
  }
  const { findings, looks } = checkUnits(stage, units);
  const setting: Setting = nearBlocks ? { extras: plainBlocks() } : {};
  const crowd = checkCrowd(stage, looks, 40);
  const markers = checkMarkers(stage, setting, looks, crowd.units, [LAND.strips / 2]);
  return {
    findings: [...findings, ...eitherBorder(checkGround(stage), markers.findings), ...checkHiding(stage, setting, looks, LANE_PROBE.id), ...crowd.findings],
    image: toCanvas(stage.picture({ ...setting, units: crowd.units })).toDataURL('image/jpeg', 0.85),
  };
}

/** Every `of`-th control, starting at `first`, so that several pages can share the work. */
async function selfTest(first = 0, of = 1): Promise<{ name: string; problems: string[]; findings: Finding[]; image: string }[]> {
  const results = [];
  for (const control of CONTROLS.filter((_, i) => i % of === first)) {
    const { findings, image } = await testControl(control);
    const failed = new Set(findings.filter(({ pass }) => !pass).map(({ check }) => check));
    const problems = [
      ...control.fails.filter((check) => !failed.has(check)).map((check) => `missed: ${check}`),
      ...[...failed].filter((check) => !control.fails.includes(check)).map((check) => `false alarm: ${check}`),
    ];
    results.push({ name: control.name, problems, findings, image });
  }
  return results;
}

// ---------------------------------------------------------------- sheets
function newCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [width, height];
  const context = sheet.getContext('2d')!;
  context.fillStyle = '#16181d';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#eef0f3';
  context.font = '20px system-ui, sans-serif';
  return [sheet, context];
}

function toCanvas(picture: Picture): HTMLCanvasElement {
  const [sheet, context] = newCanvas(picture.width, picture.height);
  context.putImageData(new ImageData(new Uint8ClampedArray(picture.data), picture.width, picture.height), 0, 0);
  return sheet;
}

const pixelsOf = (sheet: HTMLCanvasElement): Picture => sheet.getContext('2d')!.getImageData(0, 0, sheet.width, sheet.height);

function silhouettes({ width, height }: Mask, masks: { mask: Mask; color: readonly [number, number, number] }[]): HTMLCanvasElement {
  const data = new Uint8ClampedArray(width * height * 4).fill(232);
  for (let i = 0; i < width * height; i++) {
    data[i * 4 + 3] = 255;
    for (const { mask, color } of masks) if (mask.data[i]) data.set(color, i * 4);
  }
  return toCanvas({ width, height, data });
}

const INK = { robots: [201, 88, 20], nature: [20, 110, 80] } as const;
const NAMES: Record<Vision, string> = {
  normal: 'Game',
  grayscale: 'Light and dark only',
  deuteranopia: 'No green cones (deuteranopia, common)',
  protanopia: 'No red cones (protanopia)',
  tritanopia: 'No blue cones (tritanopia, rare)',
};

function viewsSheet(source: HTMLCanvasElement, masks?: Record<Side, Mask>): HTMLCanvasElement {
  const [width, height] = [Math.round(source.width / 2), Math.round(source.height / 2)];
  const half = (draw: (context: CanvasRenderingContext2D) => void) => {
    const [cell, context] = newCanvas(width, height);
    context.imageSmoothingQuality = 'high';
    draw(context);
    return cell;
  };
  const small = half((context) => context.drawImage(source, 0, 0, width, height));
  const seen = (vision: Vision) => toCanvas(withVision(pixelsOf(small), vision));
  const cells: [string, HTMLCanvasElement][] = [
    [NAMES.normal, small],
    [NAMES.grayscale, seen('grayscale')],
    ['Blurred, like a glance', half((context) => {
      context.filter = `blur(${width / 160}px)`;
      context.drawImage(source, 0, 0, width, height);
    })],
    [NAMES.deuteranopia, seen('deuteranopia')],
    [NAMES.protanopia, seen('protanopia')],
    [NAMES.tritanopia, seen('tritanopia')],
    ['Video thumbnails, 320 and 168 pixels wide', half((context) => {
      context.drawImage(source, 40, 40, 320, (320 * height) / width);
      context.drawImage(source, 400, 40, 168, (168 * height) / width);
    })],
  ];
  if (masks) {
    const both = silhouettes(masks.robots, [{ mask: masks.robots, color: INK.robots }, { mask: masks.nature, color: INK.nature }]);
    cells.push(['Outlines, robots orange and nature green', half((context) => context.drawImage(both, 0, 0, width, height))]);
  }
  const top = 34;
  const [sheet, context] = newCanvas(width * 3, (height + top) * Math.ceil(cells.length / 3));
  cells.forEach(([title, cell], i) => {
    const [x, y] = [(i % 3) * width, Math.floor(i / 3) * (height + top)];
    context.fillText(title, x + 10, y + 24);
    context.drawImage(cell, x, y + top);
  });
  return sheet;
}

/** The same fight with the border in different places, one above the other. */
function borderSheet(pictures: readonly Picture[]): HTMLCanvasElement {
  const { width = 1, height = 1 } = pictures[0] ?? {};
  const [sheet, context] = newCanvas(width / 2, (height / 2) * pictures.length);
  context.imageSmoothingQuality = 'high';
  pictures.forEach((picture, i) => context.drawImage(toCanvas(picture), 0, (i * height) / 2, width / 2, height / 2));
  return sheet;
}

/** One row per unit, at the size it has in the game. */
function unitsSheet(looks: readonly UnitLook[]): HTMLCanvasElement {
  const { width = 1, height = 1 } = looks[0]?.picture ?? {};
  const columns: [string, (look: UnitLook) => HTMLCanvasElement][] = [
    ['Game size', ({ picture }) => toCanvas(picture)],
    ['Light and dark', ({ picture }) => toCanvas(withVision(picture, 'grayscale'))],
    ['No green cones', ({ picture }) => toCanvas(withVision(picture, 'deuteranopia'))],
    ['Outline', ({ mask, side }) => silhouettes(mask, [{ mask, color: INK[side] }])],
    ['Turned around', ({ turned }) => toCanvas(turned)],
  ];
  const top = 34;
  const [sheet, context] = newCanvas(width * columns.length, (height + top) * looks.length);
  looks.forEach((look, row) => {
    columns.forEach(([title, draw], column) => {
      const y = row * (height + top);
      context.drawImage(draw(look), column * width, y + top);
      context.fillText(column === 0 ? `${look.visual}, ${look.heightPx} px tall` : title, column * width + 10, y + 24);
    });
  });
  return sheet;
}

/** The views of any picture, without checks, because nobody knows which pixels are units. */
async function viewsOf(address: string): Promise<string> {
  const image = new Image();
  image.src = address;
  await image.decode();
  const [source, context] = newCanvas(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, 0, 0);
  return viewsSheet(source).toDataURL('image/jpeg', 0.92);
}

export const readability = { testGame, selfTest, viewsOf };
declare global {
  interface Window {
    readability: typeof readability;
  }
}
window.readability = readability;
