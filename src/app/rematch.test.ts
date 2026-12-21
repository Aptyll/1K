import { expect, it } from 'vitest';
import { createLocalSession } from './local-channel';
import { createRematch } from './rematch';

const session = createLocalSession(1);

it('starts the same players again with a new seed when no module handles it', () => {
  const rematch = createRematch([{}, { playAgain: () => false }], session, 2);
  expect(rematch?.setup).toEqual({ ...session.setup, seed: 2 });
  expect(rematch?.localPlayerId).toBe(session.localPlayerId);
  expect(rematch?.commands).not.toBe(session.commands);
});

it('leaves it to a module that handles it', () => {
  expect(createRematch([{}, { playAgain: () => true }], session, 2)).toBeNull();
});

it('changes only how the computer plays when another difficulty is asked for', () => {
  const rematch = createRematch([], session, 2, 'hard')!;
  for (const [i, player] of rematch.setup.players.entries()) {
    const before = session.setup.players[i]!;
    expect(player).toEqual(before.control === 'bot' ? { ...before, difficulty: 'hard' } : before);
  }
});
