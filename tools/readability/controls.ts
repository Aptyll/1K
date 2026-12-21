import { FIELD } from '@contracts';
import type { DrawItem, ShapePart, Side, VisualDef } from '@contracts';
import type { Finding } from './checks';

/**
 * Made-up battlefields where the right answer is known: one that anybody can
 * read, and one for each way to go wrong. `--self-test` runs them all, and fails
 * if a check misses its mistake or complains about the good one.
 */
export interface Control {
  name: string;
  /** The checks that must fail. Every other check must pass. */
  fails: readonly Finding['check'][];
  visuals: VisualDef[];
  units: Map<string, Side>;
  statics: DrawItem[];
  nearBlocks: number;
  /** The visual that stands at both curbs where the border is. */
  marker?: string;
}

interface Colors {
  body: string;
  back: string;
}
const ROBOT: Colors = { body: '#ffffff', back: '#ffe0c4' };
const NATURE: Colors = { body: '#4fc474', back: '#94cc56' };

/** Upright, with its color on the back. */
const tower = (height: number, { body, back }: Colors): ShapePart[] => [
  { shape: 'box', size: [height * 0.5, height, height * 0.35], at: [0, height / 2, 0.1], color: body },
  { shape: 'box', size: [height * 0.5, height * 0.8, height * 0.3], at: [0, height * 0.55, -height * 0.3], color: back },
];
/** Low and long, with a lighter tail. */
const crawler = (height: number, { body, back }: Colors): ShapePart[] => [
  { shape: 'box', size: [height * 0.8, height * 0.7, height * 1.1], at: [0, height * 0.35, height * 0.4], color: body },
  { shape: 'box', size: [height * 0.6, height, height * 0.9], at: [0, height * 0.5, -height * 0.6], color: back },
];
/** The same from the front and the back. */
const post = (height: number, { body }: Colors): ShapePart[] => [
  { shape: 'box', size: [height * 0.6, height, height * 0.6], at: [0, height / 2, 0], color: body },
];

function control(name: string, fails: Control['fails'], change: {
  robot?: Colors; nature?: Colors; second?: typeof tower; shape?: typeof tower; ground?: [string, string]; noise?: boolean; nearBlocks?: number; marker?: string;
} = {}): Control {
  const { robot = ROBOT, nature = NATURE, shape, ground = ['#3a4a63', '#161d0e'], noise = false, nearBlocks = 0, marker } = change;
  const first = shape ?? tower;
  const second = change.second ?? crawler;
  const unit = (id: string, parts: ShapePart[]): VisualDef => ({ id, kind: 'unit', parts });
  const lane: ShapePart[] = ground.map((color, i) => ({ shape: 'box', size: [40, 1, 40], at: [i === 0 ? -20 : 20, -0.5, 0], color }));
  if (noise) {
    for (let i = 0; i < 160; i++) {
      lane.push({ shape: 'box', size: [1.2, 0.02, 1.2], at: [((i * 7) % 40) - 19.5, 0.01, ((i * 5) % 12) - 5.5], color: i % 2 ? '#c8c8c8' : '#151515' });
    }
  }
  return {
    name,
    fails,
    visuals: [
      unit('robot-first', first(2.2, robot)),
      unit('robot-second', second(2.2, robot)),
      unit('nature-first', first(2.2, nature)),
      unit('nature-second', second(2.2, nature)),
      { id: 'field-test', kind: 'prop', parts: lane },
      ...(marker ? [{ id: 'field-test-marker', kind: 'prop' as const, parts: [{ shape: 'box' as const, size: [2.4, 1.1, 0.3] as const, at: [0, 0.55, 0] as const, color: marker }] }] : []),
    ],
    units: new Map([['robot-first', 'robots'], ['robot-second', 'robots'], ['nature-first', 'nature'], ['nature-second', 'nature']]),
    statics: [{ visual: 'field-test', position: [0, 0, 0] }],
    nearBlocks,
    ...(marker && { marker: 'field-test-marker' }),
  };
}

export const CONTROLS: readonly Control[] = [
  control('readable', []),
  control('units the color of the road', ['Units stand out', 'Sides differ', 'Facing shows', 'A crowd reads'], {
    robot: { body: '#2f3b3d', back: '#334042' }, nature: { body: '#2f3b3d', back: '#334042' },
  }),
  control('both sides the same color', ['Sides differ', 'A crowd reads'], { nature: ROBOT }),
  control('red against green', ['Sides differ'], {
    robot: { body: '#ff9c8a', back: '#ffd0c4' }, nature: { body: '#66d882', back: '#6cfcbe' },
  }),
  control('every role the same shape', ['Roles differ'], { second: tower }),
  control('no front or back', ['Facing shows', 'Roles differ'], { shape: post, second: post, nature: { body: '#5fd384', back: '#5fd384' } }),
  control('the same road on both sides', ['Border shows'], { ground: ['#2f3d3f', '#2f3d3f'] }),
  control('one road, with markers at the border', [], { ground: ['#2f3d3f', '#2f3d3f'], marker: '#ff6a2a' }),
  control('markers the color of the road', ['Border shows'], { ground: ['#2f3d3f', '#2f3d3f'], marker: '#33403f' }),
  control('a noisy road', ['Lane is calm'], { noise: true }),
  control('tall buildings near the camera', ['Nothing hides the fight'], { nearBlocks: 5 }),
];

/** The lane as a flat sheet just above curbs and roots, to see how much of it is hidden. */
export const LANE_PROBE: VisualDef = {
  id: 'field-lane-probe',
  kind: 'prop',
  parts: [{ shape: 'box', size: [36, 0.02, FIELD.laneHalfWidth * 2], at: [0, 0.3, 0], color: '#ffffff' }],
};
/** A plain building, one metre tall. `nearBlocks` scales its height. */
export const blockVisual = (height: number): VisualDef => ({
  id: 'field-block',
  kind: 'building',
  parts: [{ shape: 'box', size: [5.5, height, 4], at: [0, height / 2, 0], color: '#9aa3ad' }],
});
