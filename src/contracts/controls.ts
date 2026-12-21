import type { CameraView } from './services';

/**
 * The control scheme follows StarCraft 2 and Warcraft 3, and does not change:
 * see src/modules/controls/README.md. Modules react to actions, never to keys,
 * because the player can rebind every key.
 */
type GroupNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
type LocationNumber = 1 | 2 | 3 | 4;

export type ActionId =
  // Orders
  | 'attack-move' | 'stop' | 'hold' | 'move' | 'patrol' | 'build-menu' | 'upgrade' | 'sell'
  /** One per building, added when a match starts. */
  | `build:${string}`
  // Selection
  | 'select-army' | 'idle-worker' | 'next-subgroup' | 'previous-subgroup'
  | `group-${'select' | 'set' | 'add' | 'move'}-${GroupNumber}`
  // Camera
  | 'camera-up' | 'camera-down' | 'camera-left' | 'camera-right'
  | 'camera-zoom-in' | 'camera-zoom-out' | 'camera-reset' | 'camera-rotate-left' | 'camera-rotate-right'
  | 'camera-alert' | 'camera-base' | 'camera-follow'
  | `camera-${'go' | 'save'}-${LocationNumber}`
  // Interface
  | 'menu' | 'chat' | 'ping' | 'health-bars' | 'health-bars-own' | 'health-bars-enemy' | 'pause';

export interface ActionInfo {
  id: ActionId;
  name: string;
  group: 'Orders' | 'Buildings' | 'Selection' | 'Control groups' | 'Camera' | 'Interface';
  /** Two actions may share a key only if their contexts differ. */
  context: string;
  /** For example 'A', 'Ctrl+1' or 'PageUp'. */
  defaultKeys: readonly string[];
}

/** What the player is about to do with the next left click. */
export type PointerMode = { type: 'select' } | { type: 'attack-move' } | { type: 'move' } | { type: 'place'; building: string };

/** What a click or key just did, for sounds. 'refused' is for something that cannot be done. */
export type ControlFeedback = 'select' | 'order' | 'attack' | 'place' | 'refused';

/** What the player asked of the camera since the last call. The camera decides how it moves. */
export interface CameraInput {
  /** Wanted scrolling from keys and screen edges, 1 being normal speed. +x is right and +z is towards the camera. */
  scrollX: number;
  scrollZ: number;
  /** Pixels dragged with the middle button. The ground should follow the pointer. */
  dragX: number;
  dragY: number;
  /** Steps of the mouse wheel. Positive zooms out. */
  zoom: number;
  /** Which way to turn while a key is held: -1 left, 1 right. */
  rotate: -1 | 0 | 1;
  /** Go back to the default angle and zoom. */
  reset: boolean;
  lookAt: { x: number; z: number } | null;
}

export interface Controls {
  /** What the camera showed last. */
  readonly view: CameraView;
  /** Where the pointer is, in CSS pixels, and the ground below it. */
  readonly pointer: { x: number; y: number; ground: { x: number; z: number } | null };
  readonly mode: PointerMode;
  /** True after the build key, while each building's own key works. */
  readonly buildMenuOpen: boolean;

  /** While placing a building: the free plot that a click would use, or null. */
  readonly placementPlot: number | null;

  /** Ids of the selected units and buildings. Ids are unique across both. */
  readonly selection: readonly number[];
  /** Type of the highlighted part of a mixed selection. */
  readonly subgroup: string | null;
  select(ids: readonly number[]): void;

  /** Does what the action's key does, for a button on the screen. */
  trigger(action: ActionId): void;
  /** Runs when the action's key goes down. */
  on(action: ActionId, handler: () => void): () => void;
  isHeld(action: ActionId): boolean;
  onFeedback(listener: (feedback: ControlFeedback) => void): () => void;
  /**
   * For anything Escape should close. The newest handler that returns true
   * wins. If none does, the menu opens.
   */
  onCancel(handler: () => boolean): () => void;
  /** Starts placing a building, as its key does. */
  place(building: string): void;

  /**
   * For a map of the field: gives the click to the selection, as if the player
   * had clicked that ground. Returns false for a left click that was not needed.
   */
  clickGround(x: number, z: number, button: 'left' | 'right', queued: boolean): boolean;

  /** Moves the camera to a point on the ground. */
  lookAt(x: number, z: number): void;
  /** Something the player may want to jump to with the alert key. */
  alert(x: number, z: number): void;
  /** Runs at each alert: your core was hit, or your units or buildings were attacked out of view. */
  onAlert(listener: (at: { x: number; z: number }) => void): () => void;
  /** Only for the camera. */
  takeCameraInput(): CameraInput;
  /** Only for the app. */
  setView(view: CameraView): void;

  readonly actions: readonly ActionInfo[];
  /** False while nothing in the game reacts to it yet. Its key stays reserved. */
  isUsed(action: ActionId): boolean;
  keysOf(action: ActionId): readonly string[];
  /** A key as printed on this player's keyboard, such as 'Ctrl + 1'. */
  keyLabel(key: string): string;
  /** Sets the first or second key, or clears it. Returns the actions that lost this key. */
  bind(action: ActionId, slot: 0 | 1, key: string | null): readonly ActionId[];
  resetKeys(action?: ActionId): void;
  /** Hands over the next key press instead of using it. Escape gives null. */
  captureKey(done: (key: string | null) => void): () => void;
  /** Stops game input, for a menu. Escape and the menu key still work. */
  suspend(): () => void;
}
