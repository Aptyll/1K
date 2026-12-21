import { blastDelay, plotPosition } from '@contracts';
import type { BuildingState, MatchEvent } from '@contracts';
import { expect, it } from 'vitest';
import { FallingBuildings } from './falling';

// A nature building on the robots' half, inside the blast of the robots' core.
const building: BuildingState = {
  id: 1, type: 'nature-tank-grove', role: 'tank', side: 'nature', ownerId: 'bot', plot: 6, shielded: false, hp: 0, maxHp: 100,
  level: 1, rally: null, links: [], growth: 0, strength: 1, upgradeCost: null, sellValue: 0,
} as BuildingState;
const destroyed: MatchEvent = { type: 'building-destroyed', building };
const blast: MatchEvent[] = [{ type: 'shield-broken', side: 'robots', shieldsLeft: 2, blastRadius: 45 }, destroyed];
const { x, z } = plotPosition(building.plot);
const delay = blastDelay(blast, 'nature', x, z);

it('keeps a building standing until the wave reaches it', () => {
  const falling = new FallingBuildings();
  expect(delay).toBeGreaterThan(0.25);
  expect(falling.update(blast, [], 10)).toEqual([building]);
  expect(falling.update([], [], 10 + delay - 0.01)).toEqual([building]);
  expect(falling.update([], [], 10 + delay + 0.01)).toEqual([]);
});

it('lets a building that fell in an ordinary fight go at once', () => {
  expect(new FallingBuildings().update([destroyed], [], 10)).toEqual([]);
});

it('gives way to a new building on the same plot, and to a new match', () => {
  const falling = new FallingBuildings();
  falling.update(blast, [], 10);
  expect(falling.update([], [{ ...building, id: 2 }], 10.1)).toEqual([]);
  falling.update(blast, [], 20);
  falling.clear();
  expect(falling.update([], [], 20.1)).toEqual([]);
});
