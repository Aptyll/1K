import type { Command, CommandChannel, Difficulty, MatchSession, MatchSetup } from '@contracts';

/** Applies the local player's commands on the next tick, with no network. */
export function createLocalChannel(): CommandChannel {
  let waiting: Command[] = [];
  return {
    send: (command) => void waiting.push(command),
    poll: () => waiting.splice(0),
    close: () => void (waiting = []),
  };
}

export const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/**
 * A match on this machine only: the computer plays everyone but the local player.
 * `difficulty` is for those who have none of their own, which are made-up friends.
 */
export function createOfflineSession(setup: MatchSetup, localPlayerId: string, difficulty?: Difficulty): MatchSession {
  const players = setup.players.map(
    (p) => ({ ...p, control: p.id === localPlayerId ? 'human' : 'bot', difficulty: p.difficulty ?? difficulty }) as const,
  );
  return { setup: { ...setup, players }, localPlayerId, commands: createLocalChannel() };
}

/** The computer against itself, to watch behind the lobby. */
export const createBackdropSession = (): MatchSession =>
  createOfflineSession(
    {
      seed: newSeed(),
      players: [
        { id: 'backdrop-robots', name: 'Computer', side: 'robots', control: 'bot' },
        { id: 'backdrop-nature', name: 'Computer', side: 'nature', control: 'bot' },
      ],
    },
    'nobody',
  );

/** What a newcomer plays before they have seen a menu: one against one, on the robots' side. */
export const createFirstSession = ({ id, name }: { id: string; name: string }): MatchSession =>
  createOfflineSession(
    {
      seed: newSeed(),
      players: [
        { id, name, side: 'robots', control: 'human' },
        { id: 'computer-1', name: 'Computer', side: 'nature', control: 'bot', difficulty: 'easy' },
      ],
    },
    id,
  );
