import { expect, test } from 'vitest';
import type { DrawItem, Scene, Sprite, UnitState, UnitView } from '@contracts';
import { showEvent } from './index';
import { tossed } from './motion';
import { createPlayer } from './player';
import { raiseShield } from './robots/shield';

function createFakeScene() {
  const sprites: Sprite[] = [];
  const solids: DrawItem[] = [];
  const scene: Scene = { draw: (item) => void solids.push(item), drawSprite: (sprite) => void sprites.push(sprite), addStatic: () => () => {} };
  return { scene, sprites, solids };
}
const unit: UnitState = { id: 1, type: 'u', side: 'robots', x: 3, z: 1, dirX: 1, dirZ: 0, hp: 60, maxHp: 60, action: 'attack' };
const view: UnitView = { state: unit, x: 3, z: 1 };

test('effects wait for their moment, even when a frame is longer than they are', () => {
  const ages: number[] = [];
  const player = createPlayer(createFakeScene().scene);
  player.after(0.25, () => player.play({ life: 0.1, draw: (age) => void ages.push(age) }));
  player.frame(0.2, []);
  expect(ages).toEqual([]);
  for (let i = 0; i < 5; i++) player.frame(0.2, []);
  expect(ages).toEqual([0]);
});

test('a crowd drops decoration, then attacks, and never a death', () => {
  const player = createPlayer(createFakeScene().scene);
  let drawn = 0;
  const effect = { life: 1, draw: () => void drawn++ };
  for (let i = 0; i < 500; i++) player.play(effect);
  player.play(effect, { priority: 'detail' });
  player.play(effect, { priority: 'event' });
  player.frame(0.1, []);
  expect(drawn).toBe(321);
  expect(player.detail()).toBeCloseTo(0.35);
});

test.each(['robots', 'nature'] as const)('every %s effect draws only real numbers and then stops', (side) => {
  const { scene, sprites, solids } = createFakeScene();
  const player = createPlayer(scene);
  const actor = { ...unit, side };
  for (const range of [0, 2, 6, 12]) {
    showEvent(player, { type: 'unit-attacked', unitId: 1, fromX: 0, fromZ: 0, toX: range, toZ: 0 }, () => actor);
  }
  showEvent(player, { type: 'unit-spawned', unit: actor }, () => actor);
  showEvent(player, { type: 'unit-died', unit: actor }, () => actor);
  for (let i = 0; i < 180; i++) player.frame(1 / 60, []);
  expect(sprites.length + solids.length).toBeGreaterThan(0);
  const numbers = [...sprites, ...solids].flatMap((item) => JSON.stringify(item, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'BAD' : v)));
  expect(numbers.filter((text) => text.includes('BAD'))).toEqual([]);
  sprites.length = solids.length = 0;
  player.frame(1 / 60, []);
  expect(sprites.length + solids.length).toBe(0);
});

test('a shield follows its unit, and ends when it breaks or the unit is gone', () => {
  for (const ending of ['break', 'gone']) {
    const { scene, sprites } = createFakeScene();
    const player = createPlayer(scene);
    const shield = raiseShield(player, 1);
    for (let i = 0; i < 30; i++) player.frame(1 / 30, [view]);
    expect(sprites.at(-1)!.position[0]).toBeGreaterThan(1.5);
    if (ending === 'break') shield.break();
    for (let i = 0; i < 30; i++) player.frame(1 / 30, ending === 'break' ? [view] : []);
    sprites.length = 0;
    player.frame(1 / 30, [view]);
    expect(sprites).toEqual([]);
  }
});

test('thrown pieces never sink into the ground, and come to rest', () => {
  for (let age = 0; age < 4; age += 0.01) expect(tossed([0, 1, 0], [1, 4, 0], age, 0.1).position[1]).toBeGreaterThanOrEqual(0.0999);
  expect(tossed([0, 1, 0], [1, 4, 0], 4, 0.1).resting).toBe(true);
});
