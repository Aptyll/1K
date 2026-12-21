import type { MatchSetup, Simulation } from './match';
import type { Sprite } from './sprites';
import type { DrawItem, VisualDef } from './visuals';
import type { Vec3 } from './world';

/** Where modules put things in the world. */
export interface Scene {
  /** Draws an item for this frame only. */
  draw(item: DrawItem): void;
  /** Draws a blended shape for this frame only. A renderer without blending leaves it out. */
  drawSprite?(sprite: Sprite): void;
  /** Keeps items in the world until the returned function is called. */
  addStatic(items: readonly DrawItem[]): () => void;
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

/** Colours are linear RGB, and may go above 1. */
export interface LightingState {
  /** Unit vector pointing towards the sun. */
  sunDirection: Vec3;
  sunColor: Vec3;
  skyColor: Vec3;
  groundColor: Vec3;
  fogColor: Vec3;
  /** Fog per metre. 0 is none. */
  fogDensity: number;
}

export interface LightingRig {
  update(time: number): LightingState;
}

export interface Renderer {
  readonly scene: Scene;
  /** Prepares visuals. One that fails to load is reported and drawn as a magenta box. */
  load(visuals: readonly VisualDef[]): Promise<void>;
  /** Draws the frame, then forgets every item passed to `scene.draw`. */
  render(view: CameraView, lighting: LightingState): void;
}

/** Jobs that exactly one module does. */
export interface ServiceFactories {
  renderer(canvas: HTMLCanvasElement): Promise<Renderer>;
  camera(canvas: HTMLCanvasElement): CameraRig;
  lighting(): LightingRig;
  simulation(setup: MatchSetup): Simulation;
}
