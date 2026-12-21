import { expect, it } from 'vitest';
import { Pings } from './pings';

/** Sees the ground from -20 to 20 along the lane. */
const corners = [{ x: -20, z: -20 }, { x: 20, z: -20 }, { x: 20, z: 20 }, { x: -20, z: 20 }];
const away = { x: 40, z: 0 };

it('shows a ping at the alert for four seconds', () => {
  const pings = new Pings();
  expect(pings.read(0).ping).toBeNull();
  pings.add(away, corners);
  // The frame it starts in was slow, and does not count.
  expect(pings.read(9).ping).toEqual({ ...away, closed: 0 });
  expect(pings.read(0.4).ping).toEqual({ ...away, closed: 0.5 });
  expect(pings.read(3.5).ping).not.toBeNull();
  expect(pings.read(0.2)).toEqual({ ping: null, showsTip: false });
});

it('teaches the key three times a match, and only for something out of view', () => {
  const pings = new Pings();
  const tipFor = (at: { x: number; z: number }) => {
    pings.add(at, corners);
    return pings.read(0.1).showsTip;
  };
  expect(tipFor({ x: 0, z: 0 })).toBe(false);
  expect([1, 2, 3, 4].map(() => tipFor(away))).toEqual([true, true, true, false]);
  pings.reset();
  expect(tipFor(away)).toBe(true);
});

it('stops teaching once the player has used the key, also in the next match', () => {
  const pings = new Pings();
  // Pressed with nothing to jump to, so the player may not know yet what it does.
  pings.keyUsed();
  pings.add(away, corners);
  expect(pings.read(0.1).showsTip).toBe(true);
  pings.keyUsed();
  expect(pings.read(0.1).showsTip).toBe(false);
  pings.reset();
  pings.add(away, corners);
  expect(pings.read(0.1).showsTip).toBe(false);
});
