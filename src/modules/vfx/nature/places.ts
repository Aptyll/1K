import type { Vec3 } from '@contracts';
import type { EffectPlayer } from '../player';

/** Remembers for a moment where something was shown, so that ten shots at one target do not pile up and hide it. */
export function createPlaces(gap: number, seconds: number): (player: EffectPlayer, at: Vec3) => boolean {
  const taken = new WeakMap<EffectPlayer, { x: number; z: number; until: number }[]>();
  /** Takes the place and returns true, or returns false if one within `gap` metres was taken less than `seconds` ago. */
  return (player, [x, , z]) => {
    const now = player.now();
    const places = (taken.get(player) ?? []).filter(({ until }) => until > now);
    const free = places.every((place) => Math.hypot(place.x - x, place.z - z) >= gap);
    if (free) places.push({ x, z, until: now + seconds });
    taken.set(player, places);
    return free;
  };
}
