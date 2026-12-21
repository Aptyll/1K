import { expect, test } from 'vitest';
import { modelFromGlb } from './glb';
import type { Model } from './mesh';

const ACCESSORS = [
  { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
  { bufferView: 0, byteOffset: 36, componentType: 5126, count: 3, type: 'VEC3' },
  { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
  { bufferView: 0, byteOffset: 72, componentType: 5126, count: 3, type: 'VEC2' },
];

/** Packs one triangle with UVs and two one-byte images, plus any overrides to the glTF description. */
function createGlb(overrides: object = {}): ArrayBuffer {
  const vertices = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, /* normals */ 0, 0, 1, 0, 0, 1, 0, 0, 1, /* uvs */ 0, 1, 1, 1, 0, 0]);
  const indices = new Uint16Array([0, 1, 2, 0x0807]);
  const gltf = {
    scenes: [{ nodes: [0] }],
    nodes: [{ translation: [5, 0, 0], children: [1] }, { mesh: 0, scale: [-1, 1, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 3 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.5, 0.25, 1, 1] }, emissiveFactor: [0, 1, 0] }],
    accessors: ACCESSORS,
    bufferViews: [{ byteLength: 96 }, { byteOffset: 96, byteLength: 6 }, { byteOffset: 102, byteLength: 1 }, { byteOffset: 103, byteLength: 1 }],
    ...overrides,
  };
  let json = JSON.stringify(gltf);
  json += ' '.repeat(-json.length & 3);
  const file = new Uint8Array(20 + json.length + 8 + 104);
  const header = new DataView(file.buffer);
  header.setUint32(0, 0x46546c67, true);
  header.setUint32(12, json.length, true);
  file.set(new TextEncoder().encode(json), 20);
  file.set(new Uint8Array(vertices.buffer), 28 + json.length);
  file.set(new Uint8Array(indices.buffer), 124 + json.length);
  return file.buffer;
}

const TEXTURED = {
  textures: [{ source: 0, sampler: 0 }, { source: 1 }],
  samplers: [{ wrapS: 33071 }],
  images: [{ bufferView: 2, mimeType: 'image/png' }, { bufferView: 3, mimeType: 'image/webp' }],
};

/** Position, normal and uv of a vertex. Adding 0 turns -0 into 0. */
function vertexOf({ mesh }: Model, index: number) {
  const start = index * 48;
  const floats = new Float32Array(mesh.vertices, start, 9);
  const signed = [...new Int16Array(mesh.vertices, start + 12, 8)].map((value) => Math.round((value / 32767) * 1000) / 1000 + 0);
  return { position: [...floats.slice(0, 3)], normal: signed.slice(0, 3), tangent: signed.slice(4), uv: [...floats.slice(7, 9)] };
}

test('nodes, materials and mirrored parts are read', () => {
  const model = modelFromGlb(createGlb());
  // Moved by the parent and mirrored by the child, with the normal still facing the camera.
  expect(vertexOf(model, 1)).toMatchObject({ position: [4, 0, 0], normal: [0, 0, 1], uv: [1, 1] });
  // Mirroring swaps the winding, so the triangle still faces outwards.
  expect([...model.mesh.indices]).toEqual([0, 2, 1]);
  // Missing factors have the values the glTF specification gives.
  expect(model.materials[0]).toMatchObject({ color: [0.5, 0.25, 1, 1], emission: [0, 1, 0], metallic: 1, roughness: 1, blending: 'opaque' });
});

test('a marker places the heart that another model draws', () => {
  const nodes = [{ translation: [5, 0, 0], children: [1, 2] }, { mesh: 0 }, { name: 'heart-marker', translation: [0, 2, 0], scale: [0.5, 0.5, 0.5] }];
  expect(modelFromGlb(createGlb({ nodes })).mesh.heart).toEqual([5, 2, 0, 0.5]);
  expect(modelFromGlb(createGlb()).mesh.heart).toEqual([0, 0, 0, 0]);
});

test('textures, cutouts and wrapping are read', () => {
  const model = modelFromGlb(
    createGlb({
      ...TEXTURED,
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, normalTexture: { index: 1, scale: 0.5 }, alphaMode: 'MASK', doubleSided: true }],
    }),
  );
  expect(model.materials[0]).toMatchObject({ blending: 'cutout', doubleSided: true, bumpiness: 0.5 });
  expect(model.materials[0]!.textures.color).toEqual({ image: 0, wrapU: 'clamp-to-edge', wrapV: 'repeat' });
  expect(model.images.map(({ bytes, type }) => [bytes[0], type])).toEqual([[7, 'image/png'], [8, 'image/webp']]);
  // The part is mirrored: u runs towards -X, and green, which is up in the image, still runs towards +Y.
  expect(vertexOf(model, 0).tangent).toEqual([-1, 0, 0, -1]);
});

test('a texture mapping is applied to the UVs, and different mappings are refused', () => {
  const extensions = { KHR_texture_transform: { offset: [0.5, 0], scale: [4, 2] } };
  const moved = { pbrMetallicRoughness: { baseColorTexture: { index: 0, extensions } } };
  expect(vertexOf(modelFromGlb(createGlb({ ...TEXTURED, materials: [moved] })), 1).uv).toEqual([4.5, 2]);
  const mixed = { ...moved, name: 'road', normalTexture: { index: 1 } };
  expect(() => modelFromGlb(createGlb({ ...TEXTURED, materials: [mixed] }))).toThrow('"road" must all use the same UV map');
});

const LEVEL_NODES = [
  { children: [1, 3], translation: [5, 0, 0] },
  { mesh: 0, name: 'tree', extensions: { MSFT_lod: { ids: [2] } }, extras: { MSFT_screencoverage: [0.25, 0] } },
  { mesh: 0, scale: [2, 2, 2] },
  { mesh: 0, translation: [0, 0, 1] },
];

test('simpler versions of a model are read, and the rest belongs to every version', () => {
  const model = modelFromGlb(createGlb({ nodes: LEVEL_NODES }));
  expect(model.levelLimits).toEqual([0.25]);
  expect(model.mesh.groups).toEqual([0, 1, undefined].map((level, i) => ({ first: i * 3, count: 3, material: 0, level })));
  // The simpler version hangs from the same parent. It counts for neither the size nor anything else of the full one.
  expect(vertexOf(model, 4).position).toEqual([7, 0, 0]);
  expect(model.mesh.size).toBeCloseTo(2 * Math.hypot(0.5, 0.5, 0.5));
});

test('a simpler version follows the movement of the full one', () => {
  const animations = [
    { name: 'move', channels: [{ sampler: 0, target: { node: 1, path: 'translation' } }], samplers: [{ input: 4, output: 0 }] },
  ];
  const times = { bufferView: 0, byteOffset: 8, componentType: 5126, count: 2, type: 'SCALAR' };
  const { skeleton } = modelFromGlb(createGlb({ nodes: LEVEL_NODES, animations, accessors: [...ACCESSORS, times] }));
  const joints = [0, 3, 6].map((vertex) => skeleton!.influences[vertex * 8]);
  expect(joints[1]).toBe(joints[0]);
  expect(joints[2]).not.toBe(joints[0]);
});

test('unclear distance versions are refused', () => {
  const nodes = (extras: object, other = {}) => ({ nodes: [LEVEL_NODES[0], { ...LEVEL_NODES[1], extras }, LEVEL_NODES[2], { ...LEVEL_NODES[3], ...other }] });
  expect(() => modelFromGlb(createGlb(nodes({})))).toThrow('"tree" does not say when');
  const { extensions, extras } = LEVEL_NODES[1]!;
  expect(() => modelFromGlb(createGlb(nodes(extras!, { extensions, extras })))).toThrow('only one of its objects');
});

test('files it cannot read are refused with a reason', () => {
  expect(() => modelFromGlb(new ArrayBuffer(64))).toThrow('not a .glb');
  expect(() => modelFromGlb(createGlb({ extensionsRequired: ['KHR_draco_mesh_compression'] }))).toThrow('KHR_draco_mesh_compression');
  expect(() => modelFromGlb(createGlb({ scenes: [{ nodes: [] }] }))).toThrow('no triangles');
});
