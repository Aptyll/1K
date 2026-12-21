import type { Vec3 } from '@contracts';
import type { Mesh } from './mesh';

/** How a material treats what is behind it. */
export type Blending = 'opaque' | 'cutout' | 'blended';

export const TEXTURE_SLOTS = ['color', 'surface', 'normal', 'emission', 'occlusion'] as const;
export type TextureSlot = (typeof TEXTURE_SLOTS)[number];

export interface TextureUse {
  /** Index into the model's images. */
  image: number;
  wrapU: GPUAddressMode;
  wrapV: GPUAddressMode;
}

/** A glTF material. Colours are linear, and factors multiply the textures. */
export interface Material {
  name: string;
  color: readonly [r: number, g: number, b: number, a: number];
  emission: Vec3;
  metallic: number;
  roughness: number;
  /** Strength of the normal map. */
  bumpiness: number;
  /** Strength of the occlusion map. */
  occlusion: number;
  /** A cutout shows where its alpha is above this. */
  cutoff: number;
  blending: Blending;
  doubleSided: boolean;
  textures: Partial<Record<TextureSlot, TextureUse>>;
}

export const DEFAULT_MATERIAL: Material = {
  name: '',
  color: [1, 1, 1, 1],
  emission: [0, 0, 0],
  metallic: 0,
  roughness: 0.6,
  bumpiness: 1,
  occlusion: 1,
  cutoff: 0.5,
  blending: 'opaque',
  doubleSided: false,
  textures: {},
};

/** The material that marks a model's glowing heart, which lights the shells around it. */
export const HEART_MATERIAL = 'heart-glow';

/** Matches `Material` in frame.wgsl. */
export const FLOATS_PER_MATERIAL = 20;

export function encodeMaterials(
  materials: readonly Material[],
  heart: Mesh['heart'],
  heartJoint = 0,
  lookOf: (name: string) => number = () => 0,
): Float32Array<ArrayBuffer> {
  const data = new Float32Array(materials.length * FLOATS_PER_MATERIAL);
  const whole = new Uint32Array(data.buffer);
  materials.forEach((material, i) => {
    const { color, emission, metallic, roughness, bumpiness, occlusion, cutoff, blending, textures } = material;
    // Without a map, its strength is zero, so the shader needs no branches.
    data.set([...color, ...emission, metallic, roughness, textures.normal ? bumpiness : 0, textures.occlusion ? occlusion : 0], i * FLOATS_PER_MATERIAL);
    data[i * FLOATS_PER_MATERIAL + 11] = blending === 'cutout' ? cutoff : 0;
    whole[i * FLOATS_PER_MATERIAL + 12] = lookOf(material.name);
    whole[i * FLOATS_PER_MATERIAL + 13] = heartJoint;
    data.set(heart, i * FLOATS_PER_MATERIAL + 16);
  });
  return data;
}

/** Materials with the same key can share one draw call. */
export const drawKey = ({ blending, doubleSided, textures }: Material): string =>
  JSON.stringify([blending, doubleSided, TEXTURE_SLOTS.map((slot) => textures[slot] ?? null)]);
