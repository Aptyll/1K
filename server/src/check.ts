import { lobbyRules } from '@contracts';
import type { ClientMessage, Command, Difficulty, LobbyAction } from '@contracts';

/** Nothing a browser sends can be trusted, so each message is rebuilt field by field. */
type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const isPlace = (value: unknown): value is number => Number.isFinite(value) && Math.abs(value as number) <= 1000;
/** More than a player could ever select. */
const isIds = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= 400 && value.every((id) => isWhole(id));
const isDifficulty = (value: unknown): value is Difficulty =>
  isText(value, 20) && Object.hasOwn(lobbyRules.DIFFICULTIES, value);
const ORDERS = ['move', 'attack', 'hold', 'stop'] as const;
/** Computer players have ids that start with `computer-`, so nobody else may. */
const isPlayerId = (value: unknown): value is string =>
  isText(value, 40) && /^[a-z0-9-]{8,}$/.test(value) && !value.startsWith('computer-');

/** The sender's own id replaces whatever they claimed. */
function readCommand(value: unknown, playerId: string): Command | null {
  if (!isFields(value)) return null;
  switch (value.type) {
    case 'build':
      return isText(value.building, 40) && isWhole(value.plot, 1000)
        ? { type: 'build', playerId, building: value.building, plot: value.plot }
        : null;
    case 'upgrade':
      if (!isWhole(value.buildingId) || (value.elite !== undefined && value.elite !== true)) return null;
      return { type: 'upgrade', playerId, buildingId: value.buildingId, ...(value.elite && { elite: true }) };
    case 'sell':
      return isWhole(value.buildingId) ? { type: 'sell', playerId, buildingId: value.buildingId } : null;
    case 'order': {
      const { unitIds, x, z, targetId, queued } = value;
      const order = ORDERS.find((known) => known === value.order);
      if (!order || !isIds(unitIds)) return null;
      const command: Extract<Command, { type: 'order' }> = { type: 'order', playerId, unitIds, order };
      if (x !== undefined || z !== undefined) {
        if (!isPlace(x) || !isPlace(z)) return null;
        Object.assign(command, { x, z });
      }
      if (targetId !== undefined) {
        if (!isWhole(targetId)) return null;
        command.targetId = targetId;
      }
      if (queued !== undefined) {
        if (queued !== true) return null;
        command.queued = queued;
      }
      return command;
    }
    case 'rally': {
      const { buildingIds, point } = value;
      if (!isIds(buildingIds)) return null;
      if (point === null) return { type: 'rally', playerId, buildingIds, point };
      return isFields(point) && isPlace(point.x) && isPlace(point.z)
        ? { type: 'rally', playerId, buildingIds, point: { x: point.x, z: point.z } }
        : null;
    }
    case 'surrender':
      return { type: 'surrender', playerId };
    default:
      return null;
  }
}

function readAction(value: unknown): LobbyAction | null {
  if (!isFields(value)) return null;
  const { type, seat, ready, name, mode, access, id, difficulty } = value;
  switch (type) {
    case 'move':
      return isWhole(seat, 20) ? { type, seat } : null;
    case 'ready':
      return typeof ready === 'boolean' ? { type, ready } : null;
    case 'rename':
      return isText(name, 200) ? { type, name } : null;
    case 'mode':
      return isText(mode, 20) && Object.hasOwn(lobbyRules.MODES, mode) ? { type, mode: mode as lobbyRules.Mode } : null;
    case 'access':
      return isText(access, 20) && Object.hasOwn(lobbyRules.ACCESS, access)
        ? { type, access: access as lobbyRules.Access }
        : null;
    case 'difficulty':
      return isWhole(seat, 20) && isDifficulty(difficulty) ? { type, seat, difficulty } : null;
    case 'remove':
      return isText(id, 40) ? { type, id } : null;
    case 'start':
      return { type };
    default:
      return null;
  }
}

/** Null for anything that a real copy of the game would not send. */
export function readMessage(text: string, playerId: string): ClientMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isFields(value)) return null;
  switch (value.type) {
    case 'hello': {
      const { version, id, secret, name, difficulty } = value;
      if (!isWhole(version) || !isPlayerId(id) || !isText(secret, 100) || secret.length < 20) return null;
      if (!isText(name, 200) || !isDifficulty(difficulty)) return null;
      return { type: 'hello', version, id, secret, name, difficulty };
    }
    case 'lobby': {
      const action = readAction(value.action);
      return action && { type: 'lobby', action };
    }
    case 'chat':
      return isText(value.text, 1000) ? { type: 'chat', text: value.text } : null;
    case 'command': {
      const command = readCommand(value.command, playerId);
      return command && { type: 'command', command };
    }
    case 'checksum':
      return isWhole(value.tick) && Number.isFinite(value.value)
        ? { type: 'checksum', tick: value.tick, value: value.value as number }
        : null;
    case 'match-left':
    case 'goodbye':
      return { type: value.type };
    default:
      return null;
  }
}
