import { LAND, borderX } from '@contracts';
import type { MatchState, Side } from '@contracts';

/** How far the posts lean into a strip that is about to be taken, in metres. The rest of the way they slide when it falls. */
const CREEP = 2.5;
/** Share of the distance left after one second of sliding. */
const LEFT_AFTER_A_SECOND = 0.02;
/** A new match may start somewhere else entirely. Then the posts stand there at once. */
const JUMP = LAND.stripWidth * 3;

/** Where the posts want to stand. */
export const frontLineX = ({ border, capture }: MatchState['land']): number => borderX(border) + capture * CREEP;

/** Where the posts stand after `dt` more seconds. */
export function slide(from: number, to: number, dt: number): number {
  if (Math.abs(to - from) > JUMP) return to;
  return to + (from - to) * LEFT_AFTER_A_SECOND ** dt;
}

/** While the banners pass this close to a post, in metres, it shows the caps of both sides. */
const PASSING = 0.8;

/** Whose caps a road post wears while the banners stand at `front`. */
export function capsAt(post: number, front: number): Side[] {
  if (Math.abs(post - front) < PASSING) return ['robots', 'nature'];
  return [post < front ? 'robots' : 'nature'];
}
