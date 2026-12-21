import type { Command, CommandChannel, MatchSession } from '@contracts';

/** Applies the local player's commands on the next tick, with no network. */
export function createLocalChannel(): CommandChannel {
  let waiting: Command[] = [];
  return {
    send: (command) => void waiting.push(command),
    poll: () => {
      const commands = waiting;
      waiting = [];
      return commands;
    },
    close: () => void (waiting = []),
  };
}

/** One player on the robots' side against a bot, or two bots. */
export const createLocalSession = (seed: number, botsOnly = false): MatchSession => ({
  setup: {
    seed,
    players: [
      { id: 'player-1', name: 'Player', side: 'robots', control: botsOnly ? 'bot' : 'human' },
      { id: 'bot-1', name: 'Bot', side: 'nature', control: 'bot' },
    ],
  },
  localPlayerId: 'player-1',
  commands: createLocalChannel(),
});
