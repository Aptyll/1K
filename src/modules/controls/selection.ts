import type { Target } from './picking';

/** StarCraft 2's rule for a box: your units, or else your buildings. Never the enemy's. */
export function choose(targets: readonly Target[]): Target[] {
  const own = targets.filter((target) => target.own);
  const units = own.filter((target) => target.kind === 'unit');
  return units.length ? units : own;
}

/** What is selected, and the numbered control groups. Holds ids only. */
export class Selection {
  ids: readonly number[] = [];
  private groups = new Map<number, readonly number[]>();
  private highlighted = 0;

  clear(): void {
    this.ids = [];
    this.groups.clear();
    this.highlighted = 0;
  }

  set(ids: readonly number[]): void {
    this.ids = [...new Set(ids)];
    this.highlighted = 0;
  }

  /** Shift: adds, or removes when everything given is selected already. */
  toggle(ids: readonly number[]): void {
    const all = ids.every((id) => this.ids.includes(id));
    this.set(all ? this.ids.filter((id) => !ids.includes(id)) : [...this.ids, ...ids]);
  }

  add(ids: readonly number[]): void {
    this.set([...this.ids, ...ids]);
  }

  group(number: number): readonly number[] {
    return this.groups.get(number) ?? [];
  }

  /** `move` also takes the selection out of every other group. */
  assign(number: number, how: 'set' | 'add' | 'move'): void {
    if (!this.ids.length) return;
    if (how === 'move') {
      for (const [other, ids] of this.groups) this.groups.set(other, ids.filter((id) => !this.ids.includes(id)));
    }
    this.groups.set(number, how === 'add' ? [...new Set([...this.group(number), ...this.ids])] : this.ids);
  }

  /** Forgets everything that is no longer in the match. */
  keepOnly(exists: (id: number) => boolean): void {
    if (!this.ids.every(exists)) this.ids = this.ids.filter(exists);
    for (const [number, ids] of this.groups) if (!ids.every(exists)) this.groups.set(number, ids.filter(exists));
  }

  /** The highlighted type, from the types in the selection. */
  subgroup(types: readonly string[]): string | null {
    return types.length ? types[this.highlighted % types.length]! : null;
  }

  cycle(step: 1 | -1, types: readonly string[]): void {
    if (types.length) this.highlighted = (this.highlighted + step + types.length) % types.length;
  }
}
