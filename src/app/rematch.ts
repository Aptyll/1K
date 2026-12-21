import type { Difficulty, MatchSession, ModuleInstance } from '@contracts';
import { createLocalChannel } from './local-channel';

/** The match to start when the player asks for another one, or null if a module takes care of it. */
export function createRematch(
  instances: readonly ModuleInstance[],
  { setup, localPlayerId }: MatchSession,
  seed: number,
  difficulty?: Difficulty,
): MatchSession | null {
  if (instances.some((instance) => instance.playAgain?.(difficulty))) return null;
  const players = setup.players.map((p) => (difficulty && p.control === 'bot' ? { ...p, difficulty } : p));
  return { setup: { ...setup, players, seed }, localPlayerId, commands: createLocalChannel() };
}
