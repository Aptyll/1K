import { expect, test } from 'vitest';
import type { CameraView } from '@contracts';
import { Projection } from './picking';
import type { Target } from './picking';
import { Selection, choose } from './selection';

const target = (id: number, x: number, z: number, more: Partial<Target> = {}): Target => ({
  id, type: 'robot-scout', kind: 'unit', side: 'robots', own: true, friendly: true, x, z, radius: 0.8, height: 2, health: 1, ...more,
});
const view: CameraView = { eye: [5, 40, 36], target: [5, 0, 0], fovY: 0.35 };
const projection = new Projection(view, 1600, 900);

test('the middle of the screen is where the camera looks, and points survive the round trip', () => {
  expect(projection.toGround(800, 450)!.x).toBeCloseTo(5);
  expect(projection.toGround(800, 450)!.z).toBeCloseTo(0);
  const at = projection.toScreen([11, 0, -4])!;
  expect(at.x, 'right is right').toBeGreaterThan(800);
  expect(at.y, 'far is up').toBeLessThan(450);
  expect(projection.toGround(at.x, at.y)).toEqual({ x: expect.closeTo(11), z: expect.closeTo(-4) });
});

test('a click picks the nearest thing under it, or nothing', () => {
  const targets = [target(1, 0, 0), target(2, 1.5, 0)];
  const at = (x: number, y: number, z: number) => projection.toScreen([x, y, z])!;
  const head = at(1.5, 1.8, 0);
  expect(projection.pick(targets, head.x, head.y)?.id).toBe(2);
  const beside = at(8, 0, 5);
  expect(projection.pick(targets, beside.x, beside.y)).toBeNull();
});

test('a box takes your units first, then your buildings, and never the enemy', () => {
  const building = target(3, 2, 2, { kind: 'building' });
  const enemy = target(4, 1, 1, { own: false, friendly: false });
  const everything = projection.inBox([target(1, 0, 0), building, enemy, target(9, 40, 0)], { left: 0, top: 0, right: 1600, bottom: 900 });
  expect(everything.map(({ id }) => id)).toEqual([1, 3, 4]);
  expect(choose(everything).map(({ id }) => id)).toEqual([1]);
  expect(choose([building, enemy]).map(({ id }) => id)).toEqual([3]);
  expect(choose([enemy])).toEqual([]);
});

test('Shift adds, and removes what is selected already', () => {
  const selection = new Selection();
  selection.set([1, 2]);
  selection.toggle([3]);
  expect(selection.ids).toEqual([1, 2, 3]);
  selection.toggle([1]);
  expect(selection.ids).toEqual([2, 3]);
});

test('control groups set, add, move and forget the dead', () => {
  const selection = new Selection();
  selection.set([1, 2]);
  selection.assign(1, 'set');
  selection.set([3]);
  selection.assign(1, 'add');
  expect(selection.group(1)).toEqual([1, 2, 3]);
  selection.assign(2, 'move');
  expect(selection.group(1)).toEqual([1, 2]);
  expect(selection.group(2)).toEqual([3]);
  selection.set([]);
  selection.assign(1, 'set');
  expect(selection.group(1), 'an empty selection keeps the group').toEqual([1, 2]);
  selection.keepOnly((id) => id !== 2);
  expect(selection.group(1)).toEqual([1]);
});

test('Tab goes round the types in a mixed selection', () => {
  const selection = new Selection();
  const types = ['robot-scout', 'robot-tank'];
  expect(selection.subgroup(types)).toBe('robot-scout');
  selection.cycle(1, types);
  expect(selection.subgroup(types)).toBe('robot-tank');
  selection.cycle(1, types);
  expect(selection.subgroup(types)).toBe('robot-scout');
  selection.cycle(-1, types);
  expect(selection.subgroup(types)).toBe('robot-tank');
  expect(selection.subgroup([])).toBeNull();
});
