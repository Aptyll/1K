import type { MatchState } from '@contracts';

/** Folds the parts of a match that every machine must agree on into one 32-bit number. */
export function checksumOf(state: MatchState): number {
  const number = new Float64Array(1);
  const halves = new Uint32Array(number.buffer);
  let hash = 0x811c9dc5;
  const add = (value: number) => {
    number[0] = value;
    hash = Math.imul(hash ^ halves[0]!, 0x01000193);
    hash = Math.imul(hash ^ halves[1]!, 0x01000193);
  };
  add(state.tick);
  add(state.land.border);
  add(state.land.capture);
  for (const { hp, shields } of [state.bases.robots, state.bases.nature]) {
    add(hp);
    add(shields);
  }
  for (const { gold } of state.players) add(gold);
  for (const { id, plot, hp, level } of state.buildings) for (const value of [id, plot, hp, level]) add(value);
  for (const { id, x, z, hp } of state.units) for (const value of [id, x, z, hp]) add(value);
  return hash >>> 0;
}
