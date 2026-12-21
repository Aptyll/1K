import type { Vec3 } from '@contracts';
import { fromTranslationRotationScale, identity, multiply } from './matrix';
import type { Mat4 } from './matrix';
import { MeshBuilder } from './mesh';
import type { Mesh } from './mesh';

/**
 * Reads a .glb as one still mesh with flat material colours. Textures, skins
 * and animation clips are skipped for now, so the model shows in its rest pose.
 */
interface Gltf {
  extensionsRequired?: string[];
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: { mesh?: number; children?: number[]; matrix?: number[]; translation?: Vec3; rotation?: number[]; scale?: Vec3 }[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[] }[];
  materials?: {
    pbrMetallicRoughness?: { baseColorFactor?: number[] };
    emissiveFactor?: Vec3;
    extensions?: { KHR_materials_emissive_strength?: { emissiveStrength?: number } };
  }[];
  accessors?: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; sparse?: unknown }[];
  bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}

/** Required extensions that can be ignored without reading the mesh wrongly. */
const HARMLESS_EXTENSIONS = new Set(['KHR_materials_emissive_strength', 'KHR_texture_transform']);
const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC3: 3 };
const TRIANGLES = 4;

export function meshFromGlb(data: ArrayBuffer): Mesh {
  const file = new DataView(data);
  if (data.byteLength < 20 || file.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb file');
  const jsonLength = file.getUint32(12, true);
  const gltf: Gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLength)));
  const binaryStart = 20 + jsonLength + 8;

  const unsupported = (gltf.extensionsRequired ?? []).filter((name) => !HARMLESS_EXTENSIONS.has(name));
  if (unsupported.length) throw new Error(`export it without ${unsupported.join(', ')}`);

  function read(index: number): Float32Array | Uint32Array {
    const accessor = gltf.accessors![index]!;
    if (accessor.bufferView === undefined || accessor.sparse) throw new Error('sparse data is not supported');
    const view = gltf.bufferViews![accessor.bufferView]!;
    const readers: Record<number, [number, (offset: number) => number]> = {
      5121: [1, (offset) => file.getUint8(offset)],
      5123: [2, (offset) => file.getUint16(offset, true)],
      5125: [4, (offset) => file.getUint32(offset, true)],
      5126: [4, (offset) => file.getFloat32(offset, true)],
    };
    const reader = readers[accessor.componentType];
    const width = COMPONENTS[accessor.type];
    if (!reader || !width) throw new Error(`unsupported vertex data (${accessor.type} ${accessor.componentType})`);
    const [bytes, readValue] = reader;
    const stride = view.byteStride ?? bytes * width;
    const start = binaryStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const out = accessor.componentType === 5126 ? new Float32Array(accessor.count * width) : new Uint32Array(accessor.count * width);
    for (let i = 0; i < accessor.count; i++) {
      for (let c = 0; c < width; c++) out[i * width + c] = readValue(start + i * stride + c * bytes);
    }
    return out;
  }

  const builder = new MeshBuilder();
  function visit(nodeIndex: number, parent: Mat4): void {
    const node = gltf.nodes![nodeIndex]!;
    const local = node.matrix
      ? new Float32Array(node.matrix)
      : fromTranslationRotationScale(node.translation ?? [0, 0, 0], node.rotation ?? [0, 0, 0, 1], node.scale ?? [1, 1, 1]);
    const world = multiply(parent, local);
    for (const primitive of node.mesh === undefined ? [] : gltf.meshes![node.mesh]!.primitives) {
      if ((primitive.mode ?? TRIANGLES) !== TRIANGLES) continue;
      const { POSITION, NORMAL } = primitive.attributes;
      if (POSITION === undefined || NORMAL === undefined) throw new Error('export it with normals');
      const positions = read(POSITION);
      const indices = primitive.indices === undefined ? Uint32Array.from({ length: positions.length / 3 }, (_, i) => i) : read(primitive.indices);
      const material = primitive.material === undefined ? undefined : gltf.materials![primitive.material];
      const [r = 1, g = 1, b = 1] = material?.pbrMetallicRoughness?.baseColorFactor ?? [];
      const strength = material?.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
      const emission = material?.emissiveFactor ?? [0, 0, 0];
      builder.add(positions, read(NORMAL), indices, world, [r, g, b], [emission[0] * strength, emission[1] * strength, emission[2] * strength]);
    }
    for (const child of node.children ?? []) visit(child, world);
  }
  for (const root of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) visit(root, identity());

  const mesh = builder.build();
  if (!mesh.indices.length) throw new Error('it contains no triangles');
  return mesh;
}
