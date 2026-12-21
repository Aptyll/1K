import type { ActionId } from './controls';

/** What the player chose in the settings menu. Every module reads its own values from here. */
export interface Settings {
  graphics: {
    /** Share of the screen's own resolution to draw at, 0.5 to 1. */
    resolution: number;
    /** Frames per second, or 0 for no limit. */
    frameLimit: number;
    /** 1 is unchanged. */
    brightness: number;
    showFrameRate: boolean;
  };
  /** Volumes from 0 to 1. Multiply by `master`. */
  audio: {
    master: number;
    music: number;
    effects: number;
    interface: number;
    muteInBackground: boolean;
  };
  controls: {
    edgeScroll: boolean;
    /** Speeds are multipliers. 1 is normal. */
    edgeScrollSpeed: number;
    keyScrollSpeed: number;
    dragSpeed: number;
    zoomSpeed: number;
    invertDrag: boolean;
    /** Only the keys the player changed. Use `controls.keysOf` to read keys. */
    keys: Partial<Record<ActionId, readonly string[]>>;
  };
  gameplay: {
    /** Bars always show for the selection, and while the health bar key is held. */
    healthBars: 'selected' | 'damaged' | 'always';
    orderMarkers: boolean;
    /** A ring in the side's own shape under every unit. */
    sideRings: boolean;
    matchClock: boolean;
  };
  interface: {
    /** Also on the page as the CSS variable `--ui-scale`. */
    scale: number;
    /** Own and enemy markers, on the page as `--own-color` and `--enemy-color`. */
    markerColors: 'green-red' | 'blue-orange' | 'white-magenta';
    cursorSize: 'normal' | 'large' | 'huge';
    /** Also on the page as `data-high-contrast` on the root element. */
    highContrast: boolean;
    /** Also on the page as `data-reduce-motion` on the root element. */
    reduceMotion: boolean;
  };
}

export type SettingsSection = keyof Settings;

export interface SettingsStore {
  readonly current: Readonly<Settings>;
  readonly defaults: Readonly<Settings>;
  /** Applies and saves at once. */
  change<S extends SettingsSection>(section: S, patch: Partial<Settings[S]>): void;
  reset(section: SettingsSection): void;
  /** Called after every change, until the returned function is called. */
  subscribe(listener: (settings: Readonly<Settings>) => void): () => void;
}
