import type { Controls } from './controls';
import type { MatchSetup, Simulation } from './match';
import type { MaterialLibrary } from './materials';
import type { SettingsStore } from './settings';
import type { Sprite } from './sprites';
import type { ClipName, DrawItem, VisualDef } from './visuals';
import type { Vec3 } from './world';

/** Where modules put things in the world. */
export interface Scene {
  /** Draws an item for this frame only. */
  draw(item: DrawItem): void;
  /** Draws a blended shape for this frame only. A renderer without blending leaves it out. */
  drawSprite?(sprite: Sprite): void;
  /** Keeps items in the world until the returned function is called. */
  addStatic(items: readonly DrawItem[]): () => void;
  /** How long a visual's clip lasts, in seconds, or undefined if its model has no such clip. */
  clipLength(visual: string, clip: ClipName): number | undefined;
}

export interface CameraView {
  eye: Vec3;
  target: Vec3;
  /** Vertical field of view in radians. */
  fovY: number;
}

export interface CameraRig {
  update(dt: number): CameraView;
}

/** A light so far away that it shines the same way everywhere. */
export interface DirectionalLight {
  /** Unit vector pointing towards the light. */
  direction: Vec3;
  color: Vec3;
}

/**
 * Colours are linear RGB, and may go above 1. A white matte surface that faces
 * a light of colour 1 comes out as 1.
 */
export interface LightingState {
  /** Unit vector pointing towards the sun. */
  sunDirection: Vec3;
  sunColor: Vec3;
  skyColor: Vec3;
  groundColor: Vec3;
  fogColor: Vec3;
  /** Fog per metre. 0 is none. */
  fogDensity: number;
  /** Opens up the side of a unit that the sun misses. Casts no shadow. */
  fill?: DirectionalLight;
  /** Traces outlines only, and so leaves flat ground alone. Casts no shadow. */
  rim?: DirectionalLight;
  /** Multiplies the finished image before tone mapping. Default 1. */
  exposure?: number;
  /** Strength of the glow around bright areas. Default 0. */
  bloom?: number;
}

export interface LightingRig {
  update(time: number): LightingState;
}

export interface Renderer {
  readonly scene: Scene;
  /**
   * Prepares visuals, and resolves when all are ready. Until then, units and
   * buildings show as a plain stand-in, and props and effects are left out.
   * One that fails to load is reported and drawn as a magenta box. The download
   * waits for `after`.
   */
  load(visuals: readonly VisualDef[], after?: Promise<void>): Promise<void>;
  /** Draws the frame, then forgets every item passed to `scene.draw`. */
  render(view: CameraView, lighting: LightingState): void;
}

/** Sounds for buttons and orders. Battles make their own from the match events. */
export type InterfaceSound =
  /** Buttons, tabs, tick boxes and sliders in any overlay already do these two by themselves. */
  | 'ui-click' | 'ui-tick'
  | 'ui-open' | 'ui-close'
  | 'ui-select' | 'ui-order' | 'ui-attack-order'
  /** Not possible now, such as too little gold. */
  | 'ui-refused';

export interface Audio {
  /** Silent until the player's first click or key press, because browsers require one. */
  play(sound: InterfaceSound): void;
}

/** Jobs that exactly one module does. */
export interface ServiceFactories {
  settings(): SettingsStore;
  controls(canvas: HTMLCanvasElement, needs: { settings: SettingsStore }): Controls;
  materials(): MaterialLibrary;
  renderer(canvas: HTMLCanvasElement, needs: { materials: MaterialLibrary; settings: SettingsStore }): Promise<Renderer>;
  camera(canvas: HTMLCanvasElement, needs: { controls: Controls; settings: SettingsStore }): CameraRig;
  lighting(): LightingRig;
  audio(): Audio;
  simulation(setup: MatchSetup): Simulation;
}
