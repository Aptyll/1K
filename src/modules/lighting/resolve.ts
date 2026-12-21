import type { DirectionalLight, LightingState, Vec3 } from '@contracts';
import type { Glow, Lamp, LightingPreset } from './preset';

/** sRGB hex to linear RGB. */
export function linear(hex: string): Vec3 {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`"${hex}" is not a colour like #ff8800`);
  const channel = (start: number): number => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

const scaled = (hex: string, by: number): Vec3 => {
  const [r, g, b] = linear(hex);
  return [r * by, g * by, b * by];
};

/** Towards the lamp. Azimuth runs from +X towards -Z, because +Z faces the camera. */
function directionOf({ elevation, azimuth }: Lamp): Vec3 {
  const up = (elevation * Math.PI) / 180;
  const around = (azimuth * Math.PI) / 180;
  return [Math.cos(up) * Math.cos(around), Math.sin(up), -Math.cos(up) * Math.sin(around)];
}

/** A Blender sun of strength pi shows a white matte surface as 1. The contract asks for 1 at 1. */
const lightOf = (lamp: Lamp): DirectionalLight => ({
  direction: directionOf(lamp),
  color: scaled(lamp.color, lamp.strength / Math.PI),
});

const ambientOf = (glow: Glow): Vec3 => scaled(glow.color, glow.strength);

/** Turns a look into the numbers that the renderer takes. */
export function resolvePreset(preset: LightingPreset): LightingState {
  const key = lightOf(preset.key);
  return {
    sunDirection: key.direction,
    sunColor: key.color,
    skyColor: ambientOf(preset.sky),
    groundColor: ambientOf(preset.bounce),
    fogColor: linear(preset.fog.color),
    fogDensity: preset.fog.density,
    fill: lightOf(preset.fill),
    rim: lightOf(preset.rim),
    exposure: 2 ** preset.exposure,
    bloom: preset.bloom ?? 0,
  };
}
