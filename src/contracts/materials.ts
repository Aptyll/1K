import names from './material-names.json';

/**
 * The looks of the art style. A model picks one with the name of its glTF
 * material, such as 'pearl-shell'. Any other name gets 'standard'. The list is
 * JSON so that the Blender tools can read it too.
 */
export const MATERIAL_NAMES: readonly string[] = names;

/** Shader code for every look, which the renderer includes in its own shader. */
export interface MaterialLibrary {
  /**
   * WGSL that defines `shadeMaterial(p: MaterialPoint, l: MaterialLight) -> vec4f`.
   * It must choose the look with `LOOK`, an override constant that the renderer
   * sets for each pipeline, so that a surface pays only for its own look.
   * The renderer declares both structs, `LOOK`, `standardMaterial` and every binding.
   * The result is linear light before fog, exposure and tone mapping, and the
   * colour is not multiplied by alpha. Call it outside of any branch, because
   * it uses derivatives.
   */
  readonly wgsl: string;
  /** The number of a look, for `LOOK`. 0 is 'standard'. */
  indexOf(materialName: string): number;
  /** Whether a look must be blended over what is behind it. */
  isTransparent(index: number): boolean;
}
