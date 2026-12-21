import type { MatchSession, ModuleInstance } from '@contracts';
import { createLocalChannel } from './local-channel';

/** The match to start when the player asks for another one, or null if a module takes care of it. */
export function createRematch(
  instances: readonly ModuleInstance[],
  { setup, localPlayerId }: MatchSession,
  seed: number,
): MatchSession | null {
  if (instances.some((instance) => instance.playAgain?.())) return null;
  return { setup: { ...setup, seed }, localPlayerId, commands: createLocalChannel() };
}
