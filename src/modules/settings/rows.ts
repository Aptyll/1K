import type { Settings, SettingsSection, SettingsStore } from '@contracts';
import { el } from './dom';

export interface Row {
  element: HTMLElement;
  /** Shows the current value again. */
  sync(): void;
}

/** The settings in a section whose value has this type. */
type NameOf<S extends SettingsSection, T> = { [K in keyof Settings[S]]: Settings[S][K] extends T ? K : never }[keyof Settings[S]] & string;

let nextId = 0;

/** A label with a short note under it, and a control on the right. */
export function row(name: string, note: string, build: (labelId: string) => HTMLElement): HTMLElement {
  const id = `setting-${nextId++}`;
  const text = el('div', {}, el('span', { id, className: 'name' }, name), ...(note ? [el('small', {}, note)] : []));
  return el('div', { className: 'row' }, text, build(id));
}

export function toggle(name: string, note: string, read: () => boolean, write: (on: boolean) => void): Row {
  const box = el('input', { type: 'checkbox', className: 'toggle' });
  box.setAttribute('role', 'switch');
  box.onchange = () => write(box.checked);
  const word = el('span');
  const element = row(name, note, (label) => {
    box.setAttribute('aria-labelledby', label);
    return el('label', { className: 'switch' }, word, box);
  });
  return {
    element,
    sync() {
      box.checked = read();
      word.textContent = box.checked ? 'On' : 'Off';
    },
  };
}

export interface Option<T> {
  value: T;
  label: string;
  /** CSS colors to show in front of the label. */
  colors?: readonly string[];
}

export function choice<T>(name: string, note: string, options: readonly Option<T>[], read: () => T, write: (value: T) => void): Row {
  const group = `choice-${nextId++}`;
  const inputs = options.map(({ value }) => {
    const input = el('input', { type: 'radio', name: group });
    input.onchange = () => write(value);
    return input;
  });
  const element = row(name, note, (label) => {
    const holder = el('div', { className: 'choice' });
    holder.setAttribute('role', 'radiogroup');
    holder.setAttribute('aria-labelledby', label);
    holder.append(
      ...options.map((option, i) => {
        const swatches = (option.colors ?? []).map((color) => {
          const swatch = el('b', { className: 'swatch' });
          swatch.style.background = color;
          return swatch;
        });
        return el('label', {}, inputs[i]!, el('span', {}, ...swatches, option.label));
      }),
    );
    return holder;
  });
  return { element, sync: () => inputs.forEach((input, i) => (input.checked = options[i]!.value === read())) };
}

export function slider(
  name: string,
  note: string,
  range: { min: number; max: number; step: number },
  read: () => number,
  write: (value: number) => void,
): Row {
  const input = el('input', { type: 'range', min: String(range.min), max: String(range.max), step: String(range.step) });
  const value = el('output');
  const show = () => {
    const share = (input.valueAsNumber - range.min) / (range.max - range.min);
    input.style.setProperty('--share', String(share));
    value.textContent = `${Math.round(input.valueAsNumber * 100)}%`;
    input.setAttribute('aria-valuetext', value.textContent);
  };
  input.oninput = () => {
    show();
    write(input.valueAsNumber);
  };
  const element = row(name, note, (label) => {
    input.setAttribute('aria-labelledby', label);
    return el('div', { className: 'slider' }, input, value);
  });
  return {
    element,
    sync() {
      input.valueAsNumber = read();
      show();
    },
  };
}

/** Rows that read and write one section of the settings. */
export function rowsFor<S extends SettingsSection>(settings: SettingsStore, section: S) {
  const read = <T>(key: keyof Settings[S]) => (): T => settings.current[section][key] as T;
  const write = (key: keyof Settings[S]) => (value: unknown) => settings.change(section, { [key]: value } as Partial<Settings[S]>);
  return {
    toggle: (key: NameOf<S, boolean>, name: string, note = '') => toggle(name, note, read<boolean>(key), write(key)),
    slider: (key: NameOf<S, number>, name: string, min: number, max: number, note = '') =>
      slider(name, note, { min, max, step: 0.05 }, read<number>(key), write(key)),
    choice: <K extends NameOf<S, string | number>>(key: K, name: string, options: readonly Option<Settings[S][K]>[], note = '') =>
      choice(name, note, options, read<Settings[S][K]>(key), write(key)),
  };
}
