/**
 * A key is written as 'A', 'Ctrl+1' or 'PageUp'. Letters are what the player's
 * keyboard prints, so that A attacks on every layout. Everything else goes by
 * position, because shifted digits and signs differ between layouts.
 */
export type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey'>;

const MODIFIERS: Record<string, string> = {
  ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ShiftLeft: 'Shift', ShiftRight: 'Shift',
};
const SIGNS: Record<string, string> = {
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Minus: '-', Equal: '=', Backquote: '`', NumpadEnter: 'Enter',
};
const LABELS: Record<string, string> = {
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'Page Up', PageDown: 'Page Down',
  CapsLock: 'Caps Lock', ScrollLock: 'Scroll Lock',
};

/** The key without modifiers, or '' for one that cannot be used. */
export function keyName({ key, code }: KeyPress): string {
  if (code === 'MetaLeft' || code === 'MetaRight' || code === '' || code === 'Unidentified') return '';
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  return MODIFIERS[code] ?? SIGNS[code] ?? code.replace(/^(?:Key|Digit)(?=.$)/, '');
}

export const isModifier = (name: string): boolean => name === 'Ctrl' || name === 'Alt' || name === 'Shift';

/** The key with the modifiers held. A modifier pressed by itself is just its name. */
export function keyOf(press: KeyPress): string {
  const name = keyName(press);
  if (!name || isModifier(name)) return name;
  return `${press.ctrlKey ? 'Ctrl+' : ''}${press.altKey ? 'Alt+' : ''}${press.shiftKey ? 'Shift+' : ''}${name}`;
}

/** Splits 'Ctrl+1' into its parts, and leaves '+' style names whole. */
export const partsOf = (key: string): string[] => key.split(/\+(?=.)/);

export const labelOf = (key: string): string =>
  partsOf(key).map((part) => LABELS[part] ?? part.replace(/^Numpad(?=.)/, 'Num ')).join(' + ');
