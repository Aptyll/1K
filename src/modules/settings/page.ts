import type { Settings, SettingsStore } from '@contracts';

/** Each pair differs in lightness as well as hue, for colourblind players. */
export const MARKERS: Record<Settings['interface']['markerColors'], readonly [own: string, enemy: string]> = {
  'green-red': ['#74f08c', '#e8402f'],
  'blue-orange': ['#5ab4ff', '#ff9a2e'],
  'white-magenta': ['#ffffff', '#ff4fd0'],
};

/** Puts the settings that are pure CSS on the page, for every module's HTML. */
export function applyToPage({ interface: ui, graphics }: Readonly<Settings>, canvas: HTMLElement | null): void {
  const root = document.documentElement;
  const [own, enemy] = MARKERS[ui.markerColors];
  root.style.setProperty('--ui-scale', String(ui.scale));
  root.style.setProperty('--own-color', own);
  root.style.setProperty('--enemy-color', enemy);
  root.toggleAttribute('data-high-contrast', ui.highContrast);
  root.toggleAttribute('data-reduce-motion', ui.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (canvas) canvas.style.filter = graphics.brightness === 1 ? '' : `brightness(${graphics.brightness})`;
}

export function followSettings(settings: SettingsStore): void {
  const apply = () => applyToPage(settings.current, document.querySelector<HTMLElement>('canvas#game'));
  settings.subscribe(apply);
  apply();
}
