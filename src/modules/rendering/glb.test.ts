import { expect, test } from 'vitest';
import { meshFromGlb } from './glb';
import { FLOATS_PER_VERTEX } from './mesh';

/** Packs one triangle, plus any overrides to the glTF description. */
function createGlb(overrides: object = {}): ArrayBuffer {
  const vertices = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, /* normals */ 0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const indices = new Uint16Array([0, 1, 2, 0]);
  const gltf = {
    scenes: [{ nodes: [0] }],
    nodes: [{ translation: [5, 0, 0], children: [1] }, { mesh: 0, scale: [-1, 1, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.5, 0.25, 1, 1] }, emissiveFactor: [0, 1, 0] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 0, byteOffset: 36, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    bufferViews: [{ byteLength: 72 }, { byteOffset: 72, byteLength: 8 }],
    ...overrides,
  };
  let json = JSON.stringify(gltf);
  json += ' '.repeat(-json.length & 3);
  const file = new Uint8Array(20 + json.length + 8 + 80);
  const header = new DataView(file.buffer);
  header.setUint32(0, 0x46546c67, true);
  header.setUint32(12, json.length, true);
  file.set(new TextEncoder().encode(json), 20);
  file.set(new Uint8Array(vertices.buffer), 28 + json.length);
  file.set(new Uint8Array(indices.buffer), 100 + json.length);
  return file.buffer;
}

test('nodes, materials and mirrored parts are read', () => {
  const { vertices, indices } = meshFromGlb(createGlb());
  // Adding 0 turns -0 into 0.
  const second = [...vertices.slice(FLOATS_PER_VERTEX, FLOATS_PER_VERTEX * 2)].map((value) => value + 0);
  // Moved by the parent and mirrored by the child, with the normal still facing the camera.
  expect(second).toEqual([4, 0, 0, 0, 0, 1, 0.5, 0.25, 1, 0, 1, 0]);
  // Mirroring swaps the winding, so the triangle still faces outwards.
  expect([...indices]).toEqual([0, 2, 1]);
});

test('files it cannot read are refused with a reason', () => {
  expect(() => meshFromGlb(new ArrayBuffer(64))).toThrow('not a .glb');
  expect(() => meshFromGlb(createGlb({ extensionsRequired: ['KHR_draco_mesh_compression'] }))).toThrow('KHR_draco_mesh_compression');
  expect(() => meshFromGlb(createGlb({ scenes: [{ nodes: [] }] }))).toThrow('no triangles');
});
