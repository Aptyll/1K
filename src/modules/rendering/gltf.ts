import type { Vec3 } from '@contracts';

export interface GltfTextureInfo {
  index: number;
  texCoord?: number;
  extensions?: { KHR_texture_transform?: { offset?: [number, number]; rotation?: number; scale?: [number, number]; texCoord?: number } };
}

export interface GltfMaterial {
  name?: string;
  pbrMetallicRoughness?: {
    baseColorFactor?: number[];
    metallicFactor?: number;
    roughnessFactor?: number;
    baseColorTexture?: GltfTextureInfo;
    metallicRoughnessTexture?: GltfTextureInfo;
  };
  normalTexture?: GltfTextureInfo & { scale?: number };
  occlusionTexture?: GltfTextureInfo & { strength?: number };
  emissiveTexture?: GltfTextureInfo;
  emissiveFactor?: Vec3;
  alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
  alphaCutoff?: number;
  doubleSided?: boolean;
  extensions?: { KHR_materials_emissive_strength?: { emissiveStrength?: number } };
}

export interface GltfNode {
  name?: string;
  mesh?: number;
  skin?: number;
  children?: number[];
  matrix?: number[];
  translation?: Vec3;
  rotation?: number[];
  scale?: Vec3;
  /** Simpler versions of this node, for use at a distance. They are in no scene. */
  extensions?: { MSFT_lod?: { ids: number[] } };
  extras?: { MSFT_screencoverage?: number[] };
}

export interface GltfAnimation {
  name?: string;
  channels: { sampler: number; target: { node?: number; path: string } }[];
  samplers: { input: number; output: number; interpolation?: 'LINEAR' | 'STEP' | 'CUBICSPLINE' }[];
}

/** The parts of a glTF file that the renderer reads. */
export interface Gltf {
  extensionsRequired?: string[];
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: GltfNode[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[] }[];
  skins?: { joints: number[]; inverseBindMatrices?: number }[];
  animations?: GltfAnimation[];
  materials?: GltfMaterial[];
  textures?: { source?: number; sampler?: number; extensions?: { EXT_texture_webp?: { source: number } } }[];
  images?: { bufferView?: number; mimeType?: string; uri?: string }[];
  samplers?: { wrapS?: number; wrapT?: number }[];
  accessors?: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean; sparse?: unknown }[];
  bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}

export interface OpenedGlb {
  gltf: Gltf;
  /** The values of an accessor, one after another. Normalized integers become fractions. */
  read(accessor: number): Float32Array | Uint32Array;
  bytes(bufferView: number): Uint8Array<ArrayBuffer>;
}

/** Required extensions that the renderer supports, or can ignore without reading the mesh wrongly. */
const KNOWN_EXTENSIONS = new Set(['KHR_materials_emissive_strength', 'KHR_texture_transform', 'KHR_mesh_quantization', 'EXT_texture_webp', 'MSFT_lod']);
const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function openGlb(data: ArrayBuffer): OpenedGlb {
  const file = new DataView(data);
  if (data.byteLength < 20 || file.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb file');
  const jsonLength = file.getUint32(12, true);
  const gltf: Gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLength)));
  const binaryStart = 20 + jsonLength + 8;

  const unsupported = (gltf.extensionsRequired ?? []).filter((name) => !KNOWN_EXTENSIONS.has(name));
  if (unsupported.length) throw new Error(`export it without ${unsupported.join(', ')}`);

  /** Component type to size in bytes, the value that means 1 when normalized, and how to read it. */
  const readers: Record<number, [number, number, (offset: number) => number]> = {
    5120: [1, 127, (offset) => file.getInt8(offset)],
    5121: [1, 255, (offset) => file.getUint8(offset)],
    5122: [2, 32767, (offset) => file.getInt16(offset, true)],
    5123: [2, 65535, (offset) => file.getUint16(offset, true)],
    5125: [4, 0, (offset) => file.getUint32(offset, true)],
    5126: [4, 0, (offset) => file.getFloat32(offset, true)],
  };
  const UNSIGNED = [5121, 5123, 5125];

  return {
    gltf,

    read(index) {
      const accessor = gltf.accessors![index]!;
      if (accessor.bufferView === undefined || accessor.sparse) throw new Error('sparse data is not supported');
      const view = gltf.bufferViews![accessor.bufferView]!;
      const reader = readers[accessor.componentType];
      const width = COMPONENTS[accessor.type];
      if (!reader || !width) throw new Error(`unsupported vertex data (${accessor.type} ${accessor.componentType})`);
      const [bytes, one, readValue] = reader;
      const stride = view.byteStride ?? bytes * width;
      const start = binaryStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      const whole = UNSIGNED.includes(accessor.componentType) && !accessor.normalized;
      const out = whole ? new Uint32Array(accessor.count * width) : new Float32Array(accessor.count * width);
      for (let i = 0; i < accessor.count; i++) {
        for (let c = 0; c < width; c++) {
          const value = readValue(start + i * stride + c * bytes);
          out[i * width + c] = accessor.normalized && one ? Math.max(value / one, -1) : value;
        }
      }
      return out;
    },

    bytes(index) {
      const { byteOffset = 0, byteLength } = gltf.bufferViews![index]!;
      return new Uint8Array(data, binaryStart + byteOffset, byteLength);
    },
  };
}
