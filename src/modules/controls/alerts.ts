import { plotPosition } from '@contracts';
import type { MatchEvent, Side } from '@contracts';
import type { Projection } from './picking';
import { basePosition } from './targets';

interface Point { x: number; z: number }

/** Where this event attacks the player, if they may not know it. A hit on the core always counts, and anything else only out of view. */
export function attackedAt(
  event: MatchEvent,
  player: { id: string; side: Side },
  isOwnUnit: (id: number) => boolean,
  projection: Pick<Projection, 'isInView'>,
): Point | null {
  if (event.type === 'base-hit') return event.side === player.side ? basePosition(player.side) : null;
  let at: Point | null = null;
  if (event.type === 'building-hit' && event.building.ownerId === player.id) at = plotPosition(event.building.plot);
  if (event.type === 'unit-attacked' && event.targetId !== null && isOwnUnit(event.targetId)) at = { x: event.toX, z: event.toZ };
  return at && !projection.isInView([at.x, 0, at.z]) ? at : null;
}
