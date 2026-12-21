import type { LightingState, Vec3 } from '@contracts';

/**
 * What a surface reflects whatever its colour, fitted to the game view of the
 * real renderer. The tone mapping takes 0.04 away again, so dark parts sink.
 */
const REFLECTION = 0.02;

/**
 * What the renderer's shader does to a matte surface, so that looks can be
 * checked without a graphics card. Leaves out shadows, the rim and fog.
 */
export function shade(albedo: Vec3, normal: Vec3, light: LightingState): Vec3 {
  const sun = Math.max(dot(normal, light.sunDirection), 0);
  const fill = light.fill ? Math.max(dot(normal, light.fill.direction), 0) : 0;
  const up = normal[1] * 0.5 + 0.5;
  const channel = (i: 0 | 1 | 2): number => {
    const ambient = light.groundColor[i] * (1 - up) + light.skyColor[i] * up;
    const lit = sun * light.sunColor[i] + fill * (light.fill?.color[i] ?? 0) + ambient;
    return (albedo[i] + REFLECTION) * lit * (light.exposure ?? 1);
  };
  return toneMap([channel(0), channel(1), channel(2)]);
}

/** Khronos PBR Neutral. Linear in, linear out. */
export function toneMap(color: Vec3): Vec3 {
  const start = 0.76;
  const darkest = Math.min(...color);
  const offset = darkest < 0.08 ? darkest - 6.25 * darkest * darkest : 0.04;
  const shifted = color.map((value) => value - offset) as [number, number, number];
  const peak = Math.max(...shifted);
  if (peak < start) return shifted;
  const room = 1 - start;
  const newPeak = 1 - (room * room) / (peak + room - start);
  const whiten = 1 - 1 / (0.15 * (peak - newPeak) + 1);
  return shifted.map((value) => value * (newPeak / peak) * (1 - whiten) + newPeak * whiten) as [number, number, number];
}

/** Perceived lightness (CIE L*) of a linear colour, from 0 to 100. */
export function lightness([r, g, b]: Vec3): number {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
