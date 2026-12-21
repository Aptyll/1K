import { expect, test } from 'vitest';
import type { BuildingState, DrawItem, Scene, Sprite, UnitState } from '@contracts';
import { fallInWave, showEvent } from './index';
import { tossed } from './motion';
import { createPlayer } from './player';
import { waveArrives, waveReach } from './side';

function createFakeScene() {
  const sprites: Sprite[] = [];
  const solids: DrawItem[] = [];
  const scene: Scene = { draw: (item) => void solids.push(item), drawSprite: (sprite) => void sprites.push(sprite), addStatic: () => () => {}, clipLength: () => undefined };
  return { scene, sprites, solids };
}
const unit: UnitState = { id: 1, type: 'u', role: 'shooter', ownerId: 'a', order: 'march', goal: null, side: 'robots', x: 3, z: 1, dirX: 1, dirZ: 0, hp: 60, maxHp: 60, action: 'attack' };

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
  for (const role of ['tank', 'runner', 'shooter', 'giant'] as const) {
    for (const range of [0, 2, 9]) {
      showEvent(player, { type: 'unit-attacked', unitId: 1, unitType: 'u', targetId: null, fromX: 0, fromZ: 0, toX: range, toZ: 0, chain: [{ x: 8, z: 2 }, { x: 8, z: 2 }], splash: 2 }, () => ({ ...actor, role }), () => 2);
    }
  }
  showEvent(player, { type: 'base-attacked', side, toX: 40, toZ: 2, splash: 2.5 }, () => actor, () => 2);
  for (const shieldsLeft of [2, 1, 0]) showEvent(player, { type: 'shield-broken', side, shieldsLeft, blastRadius: 35 }, () => actor, () => 2);
  showEvent(player, { type: 'unit-spawned', unit: actor, buildingId: 1 }, () => actor, () => 2);
  showEvent(player, { type: 'unit-died', unit: actor }, () => actor, () => 2);
  showEvent(player, { type: 'building-destroyed', building: { type: 'b', side, plot: 3, level: 1 } as BuildingState }, () => actor, () => 2);
  showEvent(player, { type: 'base-hit', side, damage: 5 }, () => actor, () => 2);
  for (let i = 0; i < 180; i++) player.frame(1 / 60, []);
  expect(sprites.length + solids.length).toBeGreaterThan(0);
  const numbers = [...sprites, ...solids].flatMap((item) => JSON.stringify(item, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'BAD' : v)));
  expect(numbers.filter((text) => text.includes('BAD'))).toEqual([]);
  sprites.length = solids.length = 0;
  player.frame(1 / 60, []);
  expect(sprites.length + solids.length).toBe(0);
});

test('thrown pieces never sink into the ground, and come to rest', () => {
  for (let age = 0; age < 4; age += 0.01) expect(tossed([0, 1, 0], [1, 4, 0], age, 0.1).position[1]).toBeGreaterThanOrEqual(0.0999);
  expect(tossed([0, 1, 0], [1, 4, 0], 4, 0.1).resting).toBe(true);
});

test('the blast wave passes a place exactly when it says it will', () => {
  for (const distance of [3, 10, 20, 34]) expect(waveReach(waveArrives(distance, 35), 35)).toBeCloseTo(distance);
});

test('attackers stand until the wave reaches them, and the nearest fall first', () => {
  const { scene, solids } = createFakeScene();
  const player = createPlayer(scene);
  const blasts = new Map([['robots', 35]] as const);
  // A tinted one is already collapsing.
  const standing = () => {
    solids.length = 0;
    player.frame(0.05, []);
    return ['near', 'far', 'safe', 'grove'].filter((type) => solids.some(({ visual, tint }) => visual === type && !tint));
  };
  const grove = { type: 'grove', side: 'nature', plot: 3, level: 1 } as BuildingState;
  expect(fallInWave(player, { type: 'unit-died', unit: { ...unit, type: 'near', side: 'nature', x: -48 } }, blasts)).toBe(true);
  expect(fallInWave(player, { type: 'unit-died', unit: { ...unit, type: 'far', side: 'nature', x: -20 } }, blasts)).toBe(true);
  expect(fallInWave(player, { type: 'unit-died', unit: { ...unit, type: 'safe', side: 'nature', x: 10 } }, blasts)).toBe(false);
  expect(fallInWave(player, { type: 'building-destroyed', building: grove }, blasts)).toBe(true);
  const seen = Array.from({ length: 24 }, standing);
  expect(seen[0]).toEqual(['near', 'far', 'grove']);
  expect(seen).toContainEqual(['far']);
  expect(seen[23]).toEqual([]);
});
