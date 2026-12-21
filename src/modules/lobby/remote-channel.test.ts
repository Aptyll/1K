import { expect, test } from 'vitest';
import type { Command } from '@contracts';
import { RemoteChannel } from './remote-channel';

const build = (plot: number): Command => ({ type: 'build', playerId: 'ann', building: 'b', plot });

test('ticks are played once the server closed them, with commands in its order', () => {
  const channel = new RemoteChannel(() => {}, () => {});
  channel.receive(2, [[1, build(1)]]);
  expect(channel.poll(0)).toBeNull();
  channel.receive(5, [[1, build(2)], [4, build(3)]]);
  expect(channel.poll(0)).toEqual([]);
  expect(channel.poll(1)).toEqual([build(1), build(2)]);
  expect(channel.ready(2)).toBe(3);
  expect(channel.poll(5)).toBeNull();
});

test('checksums from long ago are not sent while catching up', () => {
  const sent: number[] = [];
  const channel = new RemoteChannel(() => {}, () => {}, (tick) => void sent.push(tick));
  channel.receive(1000, []);
  for (const tick of [100, 800, 1000]) channel.report(tick, 7);
  expect(sent).toEqual([1000]);
});
