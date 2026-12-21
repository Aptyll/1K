import type { ActionId, ActionInfo, SettingsStore } from '@contracts';

type Keys = Partial<Record<ActionId, readonly string[]>>;

/** Which key does what: the defaults, plus whatever the player changed. */
export class Bindings {
  actions: readonly ActionInfo[] = [];

  constructor(private readonly settings: SettingsStore) {}

  private get changed(): Keys {
    return this.settings.current.controls.keys;
  }

  keysOf(id: ActionId): readonly string[] {
    return this.changed[id] ?? this.actions.find((action) => action.id === id)?.defaultKeys ?? [];
  }

  /**
   * The action for a key. Earlier contexts win. Shift also means "queue", so a
   * key that has no action with Shift falls back to the one without.
   */
  find(key: string, contexts: readonly string[]): ActionId | null {
    for (const wanted of new Set([key, key.replace('Shift+', '')])) {
      for (const context of contexts) {
        const action = this.actions.find((each) => each.context === context && this.keysOf(each.id).includes(wanted));
        if (action) return action.id;
      }
    }
    return null;
  }

  /** Gives a key to an action and takes it from any other in the same context. */
  bind(id: ActionId, slot: 0 | 1, key: string | null): ActionId[] {
    const context = this.actions.find((action) => action.id === id)?.context;
    const next: Keys = { ...this.changed };
    const lost: ActionId[] = [];
    if (key) {
      for (const other of this.actions) {
        const keys = this.keysOf(other.id);
        if (other.id === id || other.context !== context || !keys.includes(key)) continue;
        next[other.id] = keys.filter((each) => each !== key);
        lost.push(other.id);
      }
    }
    const keys: (string | null)[] = [this.keysOf(id)[0] ?? null, this.keysOf(id)[1] ?? null];
    if (key && keys[1 - slot] === key) keys[1 - slot] = null;
    keys[slot] = key;
    next[id] = keys.filter((each) => each !== null);
    this.settings.change('controls', { keys: next });
    return lost;
  }

  /** Back to the defaults for one action, or for all. */
  reset(id?: ActionId): void {
    if (!id) return this.settings.change('controls', { keys: {} });
    const defaults = this.actions.find((action) => action.id === id)?.defaultKeys ?? [];
    // Bind again, so that a default key now used elsewhere moves back here.
    this.bind(id, 1, null);
    this.bind(id, 0, defaults[0] ?? null);
    if (defaults[1]) this.bind(id, 1, defaults[1]);
    const next = { ...this.changed };
    delete next[id];
    this.settings.change('controls', { keys: next });
  }
}
