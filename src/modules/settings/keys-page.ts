import type { ActionId, ActionInfo, Controls, SettingsStore } from '@contracts';
import { el } from './dom';

/** Part of the control scheme, so the player cannot change it. */
const MOUSE = [
  ['Select, or drag a box around several', 'Left click'],
  ['Add to the selection', 'Shift + Left click'],
  ['Select every one of that type', 'Double click'],
  ['Move, attack, or set a rally point', 'Right click'],
  ['Move the camera', 'Middle drag'],
  ['Zoom', 'Wheel'],
  ['Cancel, or open this menu', 'Esc'],
] as const;

const GROUP_COLUMNS = ['select', 'set', 'add', 'move'] as const;

export interface KeysPage {
  element: HTMLElement;
  /** Shows the current keys and the actions of the current match. */
  sync(): void;
  /** Stops waiting for a key. */
  stop(): void;
}

export function createKeysPage(controls: Controls, settings: SettingsStore): KeysPage {
  const search = el('input', { type: 'search', placeholder: 'Find an action or key', autocomplete: 'off' });
  search.setAttribute('aria-label', 'Find an action or key');
  const resetAll = el('button', { type: 'button', className: 'quiet' }, 'Reset all keys');
  const list = el('div', { className: 'key-groups' });
  const message = el('p', { role: 'status', className: 'key-message' });
  const element = el('div', { className: 'keys-page' }, el('div', { className: 'key-tools' }, search, resetAll, message), list);

  let stopCapture: (() => void) | null = null;
  const nameOf = (id: ActionId): string => controls.actions.find((action) => action.id === id)?.name ?? id;
  const textOf = (id: ActionId): string => controls.keysOf(id).map(controls.keyLabel).join(' ');

  /** Says what happened, and offers to take it back. */
  function report(text: string, before: SettingsStore['current']['controls']['keys']): void {
    const undo = el('button', { type: 'button', className: 'link' }, 'Undo');
    undo.onclick = () => {
      message.replaceChildren();
      settings.change('controls', { keys: before });
    };
    message.replaceChildren(text, ' ', undo);
  }

  function change(id: ActionId, slot: 0 | 1, key: string | null): void {
    const before = settings.current.controls.keys;
    const lost = controls.bind(id, slot, key);
    const without = lost.filter((other) => !controls.keysOf(other).length).map(nameOf);
    if (!key) report(`${nameOf(id)} lost that key.`, before);
    else if (lost.length) {
      const rest = without.length ? ` ${without.join(' and ')} has no key now.` : '';
      report(`${controls.keyLabel(key)} moved from ${lost.map(nameOf).join(' and ')} to ${nameOf(id)}.${rest}`, before);
    } else message.replaceChildren();
  }

  function keyButton(id: ActionId, slot: 0 | 1): HTMLElement {
    const key = controls.keysOf(id)[slot];
    const button = el('button', { type: 'button', className: 'key', data: { key: `${id}/${slot}` } }, key ? controls.keyLabel(key) : slot ? '+' : 'None');
    button.classList.toggle('empty', !key);
    button.setAttribute('aria-label', `${nameOf(id)}, ${slot ? 'second' : 'first'} key: ${key ? controls.keyLabel(key) : 'none'}`);
    button.onclick = () => listen(button, id, slot);
    return button;
  }

  function listen(button: HTMLElement, id: ActionId, slot: 0 | 1): void {
    stop();
    button.textContent = 'Press a key';
    button.classList.add('waiting');
    const cancelCapture = controls.captureKey((key) => {
      finish();
      if (key) change(id, slot, key);
      else sync();
    });
    const clear = el('button', { type: 'button', className: 'clear' }, 'Clear');
    clear.onclick = () => {
      finish();
      change(id, slot, null);
    };
    if (controls.keysOf(id)[slot]) button.before(clear);
    // A click anywhere else means never mind.
    const elsewhere = (event: PointerEvent) => {
      if (event.target instanceof Node && !button.contains(event.target) && !clear.contains(event.target)) stop();
    };
    const finish = () => {
      cancelCapture();
      document.removeEventListener('pointerdown', elsewhere, true);
      stopCapture = null;
    };
    document.addEventListener('pointerdown', elsewhere, true);
    stopCapture = () => {
      finish();
      sync();
    };
  }

  const stop = (): void => stopCapture?.();

  function actionRow({ id, name }: ActionInfo): HTMLElement {
    const changed = settings.current.controls.keys[id] !== undefined;
    const reset = el('button', { type: 'button', className: 'link reset' }, 'Reset');
    reset.setAttribute('aria-label', `Reset ${name}`);
    reset.onclick = () => {
      message.replaceChildren();
      controls.resetKeys(id);
    };
    return el(
      'div',
      { className: 'key-row' },
      el('span', { className: 'name' }, name),
      ...(changed ? [reset] : []),
      el('div', { className: 'slots' }, keyButton(id, 0), keyButton(id, 1)),
    );
  }

  const group = (title: string, note: string, ...rows: HTMLElement[]): HTMLElement =>
    el('section', {}, el('h3', {}, title), ...(note ? [el('p', {}, note)] : []), ...rows);

  function controlGroups(): HTMLElement {
    const table = el('table', {}, el('thead', {}, el('tr', {}, ...['Group', 'Select', 'Set', 'Add to', 'Move to'].map((text) => el('th', { scope: 'col' }, text)))));
    const body = table.createTBody();
    for (let n = 1; n <= 10; n++) {
      const line = body.insertRow();
      line.append(el('th', { scope: 'row' }, String(n % 10)));
      for (const how of GROUP_COLUMNS) line.append(el('td', {}, keyButton(`group-${how}-${n as 1}`, 0)));
    }
    return group('Control groups', 'Press a group twice to jump to it.', el('div', { className: 'table' }, table));
  }

  function mouse(): HTMLElement {
    const rows = MOUSE.map(([name, input]) =>
      el('div', { className: 'key-row' }, el('span', { className: 'name' }, name), el('kbd', {}, input)));
    return group('Mouse', 'These always work the same way.', ...rows);
  }

  function sync(): void {
    const scroller = element.parentElement;
    const scrolled = scroller?.scrollTop ?? 0;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.key : undefined;
    const wanted = search.value.trim().toLowerCase();
    const matches = ({ id, name }: ActionInfo) => !wanted || `${name} ${textOf(id)}`.toLowerCase().includes(wanted);
    const isUsed = ({ id }: ActionInfo) => controls.isUsed(id);
    const { actions } = controls;
    const shown = actions.filter(matches);
    const pick = (title: string, test: (action: ActionInfo) => boolean, note = ''): HTMLElement[] => {
      const found = shown.filter(test);
      return found.length ? [group(title, note, ...found.map(actionRow))] : [];
    };
    const inGroup = (name: ActionInfo['group'], context?: string) => (action: ActionInfo) =>
      action.group === name && isUsed(action) && (!context || action.context === context);
    const plainBuilding = (action: ActionInfo) => inGroup('Buildings')(action) && !action.context.startsWith('build-');

    list.replaceChildren(
      ...(wanted ? [] : [mouse()]),
      ...pick('Orders', inGroup('Orders')),
      ...pick('Buildings', plainBuilding),
      ...pick('Robot buildings', inGroup('Buildings', 'build-robots'), 'After the Build key.'),
      ...pick('Nature buildings', inGroup('Buildings', 'build-nature'), 'After the Build key.'),
      ...pick('Selection', inGroup('Selection')),
      ...pick('Camera', inGroup('Camera')),
      ...pick('Interface', inGroup('Interface')),
      ...(wanted ? pick('Control groups', inGroup('Control groups')) : [controlGroups()]),
      ...pick('Reserved', (action) => !isUsed(action), 'Standard keys that the game does not use yet.'),
    );
    if (!list.children.length) list.append(el('p', { className: 'nothing' }, `Nothing matches “${search.value.trim()}”.`));
    resetAll.disabled = Object.keys(settings.current.controls.keys).length === 0;
    if (scroller) scroller.scrollTop = scrolled;
    if (focused) list.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  search.oninput = () => {
    sync();
    element.parentElement!.scrollTop = 0;
  };
  resetAll.onclick = () => {
    const before = settings.current.controls.keys;
    controls.resetKeys();
    report('Every key is back to standard.', before);
  };
  return { element, sync, stop };
}
