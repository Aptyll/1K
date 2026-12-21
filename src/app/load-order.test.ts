import type { VisualDef } from '@contracts';
import { expect, test } from 'vitest';
import { loadOrder } from './load-order';
import { loadVisuals } from './registry';

const model = 'x.glb';

test('what the match starts with comes first, then units and buildings, then the rest', () => {
  const visuals: VisualDef[] = [
    { id: 'spark', kind: 'effect', model },
    { id: 'tank', kind: 'unit', model },
    { id: 'road', kind: 'prop', model, early: true },
    { id: 'foundry', kind: 'building', model },
    { id: 'box', kind: 'prop', parts: [] },
    { id: 'study', kind: 'unit', model, galleryOnly: true },
  ];
  expect(loadOrder(visuals).map((group) => group.map(({ id }) => id))).toEqual([['road', 'box'], ['tank', 'foundry'], ['spark']]);
});

test('every visual is loaded once, except those for the gallery', () => {
  const visuals = [...loadVisuals().values()];
  const loaded = loadOrder(visuals).flat();
  expect(new Set(loaded).size).toBe(loaded.length);
  expect(visuals.filter((visual) => !loaded.includes(visual)).map(({ id }) => id).sort()).toEqual(['export-check', 'materials-study', 'rendering-check']);
});
