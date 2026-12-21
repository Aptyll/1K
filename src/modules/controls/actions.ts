import type { ActionId, ActionInfo } from '@contracts';

/** Keys follow StarCraft 2. Where it has none, they follow Warcraft 3. See README.md. */
const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const LOCATIONS = [1, 2, 3, 4] as const;

type Row = readonly [id: ActionId, name: string, ...keys: string[]];
const rows = (group: ActionInfo['group'], context: string, list: readonly Row[]): ActionInfo[] =>
  list.map(([id, name, ...defaultKeys]) => ({ id, name, group, context, defaultKeys }));

export const ACTIONS: readonly ActionInfo[] = [
  ...rows('Orders', 'game', [
    ['attack-move', 'Attack-move', 'A'],
    ['move', 'Move', 'M'],
    ['stop', 'Stop', 'S'],
    ['hold', 'Hold position', 'H'],
    ['patrol', 'Patrol', 'P'],
  ]),
  ...rows('Buildings', 'game', [['build-menu', 'Build', 'B']]),
  ...rows('Buildings', 'building', [
    ['upgrade', 'Upgrade', 'U'],
    ['sell', 'Sell', 'Delete'],
  ]),
  ...rows('Selection', 'game', [
    ['select-army', 'Select whole army', 'F2'],
    ['idle-worker', 'Select idle worker', 'F1'],
    ['next-subgroup', 'Next unit type in selection', 'Tab'],
    ['previous-subgroup', 'Previous unit type in selection', 'Shift+Tab'],
  ]),
  ...NUMBERS.flatMap((n) => {
    const digit = String(n % 10);
    return rows('Control groups', 'game', [
      [`group-select-${n}`, `Select group ${digit}`, digit],
      [`group-set-${n}`, `Set group ${digit}`, `Ctrl+${digit}`],
      [`group-add-${n}`, `Add to group ${digit}`, `Shift+${digit}`],
      [`group-move-${n}`, `Move to group ${digit}`, `Alt+${digit}`],
    ]);
  }),
  ...rows('Camera', 'game', [
    ['camera-up', 'Scroll up', 'ArrowUp'],
    ['camera-down', 'Scroll down', 'ArrowDown'],
    ['camera-left', 'Scroll left', 'ArrowLeft'],
    ['camera-right', 'Scroll right', 'ArrowRight'],
    ['camera-zoom-in', 'Zoom in', 'PageUp'],
    ['camera-zoom-out', 'Zoom out', 'PageDown'],
    ['camera-rotate-left', 'Turn left while held', 'Insert'],
    ['camera-rotate-right', 'Turn right while held', 'Delete'],
    ['camera-reset', 'Default view', 'Home'],
    ['camera-alert', 'Jump to last alert', 'Space'],
    ['camera-base', 'Jump to your base', 'Backspace'],
    ['camera-follow', 'Follow selection while held', 'Ctrl+F'],
    ...LOCATIONS.map((n): Row => [`camera-go-${n}`, `Go to saved view ${n}`, `F${n + 4}`]),
    ...LOCATIONS.map((n): Row => [`camera-save-${n}`, `Save view ${n}`, `Ctrl+F${n + 4}`]),
  ]),
  ...rows('Interface', 'game', [
    ['menu', 'Menu', 'F10'],
    ['chat', 'Chat', 'Enter'],
    ['ping', 'Ping the map', 'Alt+G'],
    ['health-bars', 'Show all health bars', 'Alt'],
    ['health-bars-own', 'Show your health bars', '['],
    ['health-bars-enemy', 'Show enemy health bars', ']'],
    ['pause', 'Pause', 'Pause'],
  ]),
];

/**
 * One action per building, each with a letter from its name that no other
 * building of its side uses.
 */
export function buildingActions(options: readonly { building: string; name: string; side: string }[]): ActionInfo[] {
  const taken = new Map<string, Set<string>>();
  return options.map(({ building, name, side }) => {
    const used = taken.get(side) ?? new Set<string>();
    taken.set(side, used);
    const letter = [...`${name}qwertasdfgzxcvb`.toUpperCase()].find((char) => /[A-Z]/.test(char) && !used.has(char));
    if (letter) used.add(letter);
    return {
      id: `build:${building}`,
      name: `Build ${name}`,
      group: 'Buildings',
      context: `build-${side}`,
      defaultKeys: letter ? [letter] : [],
    };
  });
}
