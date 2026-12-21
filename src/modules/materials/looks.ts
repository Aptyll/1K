import { MATERIAL_NAMES } from '@contracts';

const TRANSPARENT: ReadonlySet<string> = new Set(['light-shield']);

/** Blender names a second copy of a material 'bark.001'. That is still bark. */
export const indexOf = (materialName: string): number =>
  Math.max(0, MATERIAL_NAMES.indexOf(materialName.replace(/\.\d+$/, '')));

export const isTransparent = (index: number): boolean => TRANSPARENT.has(MATERIAL_NAMES[index] ?? '');

/** 'pearl-shell' becomes the shader constant PEARL_SHELL. */
export const shaderConstants = (): string =>
  MATERIAL_NAMES.map((name, index) => `const ${name.toUpperCase().replaceAll('-', '_')} = ${index}u;`).join('\n');
