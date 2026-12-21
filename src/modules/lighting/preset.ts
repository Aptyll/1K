/**
 * One light, in the terms of the shared benchmark scene, so that a look tuned
 * in Blender carries over.
 */
export interface Lamp {
  /** Degrees above the ground. */
  elevation: number;
  /** Where the light comes from, in degrees: 0 right, 90 away from the camera, 180 left, 270 the camera. */
  azimuth: number;
  /** The strength of a Blender sun. */
  strength: number;
  /** sRGB hex. */
  color: string;
}

/** Light from no particular direction. A strength of 1 shows a white surface in the light's own colour. */
export interface Glow {
  strength: number;
  /** sRGB hex. */
  color: string;
}

/** A complete look. The default export of `presets/<id>.ts`. */
export interface LightingPreset {
  /** The sun, and the only light that casts shadows. */
  key: Lamp;
  /** Opens up the side that the key misses. */
  fill: Lamp;
  /** Traces the outlines of units. */
  rim: Lamp;
  /** Ambient light on surfaces that face up. */
  sky: Glow;
  /** Ambient light on surfaces that face down, bounced off the ground. */
  bounce: Glow;
  /** Stops: +1 doubles the light, -1 halves it. */
  exposure: number;
  /** `density` is per metre. The colour also fills the background. */
  fog: { color: string; density: number };
  /** Glow around bright areas. Leave it out in the game view, as the art guide asks. */
  bloom?: number;
}
