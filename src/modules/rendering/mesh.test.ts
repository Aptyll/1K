import { expect, test } from 'vitest';
import { fromEuler, identity, itemMatrix, multiply, viewProjection } from './matrix';
import { DEFAULT_MATERIAL, HEART_MATERIAL, encodeMaterials } from './material';
import { MeshBuilder, SHAPES, VERTEX_LAYOUT, modelFromParts } from './mesh';
import { computeTangents } from './tangents';

const point = (m: Float32Array, [x, y, z]: number[]) =>
  [0, 1, 2, 3].map((row) => m[row]! * x! + m[4 + row]! * y! + m[8 + row]! * z! + m[12 + row]!);

test('heading turns a model from the camera towards +X', () => {
  const [x, , z] = point(itemMatrix({ visual: '', position: [0, 0, 0], heading: Math.PI / 2 }), [0, 0, 1]);
  expect(x).toBeCloseTo(1);
  expect(z).toBeCloseTo(0);
});

test('positive pitch leans the top of a model forwards', () => {
  expect(point(itemMatrix({ visual: '', position: [0, 0, 0], pitch: 0.2 }), [0, 1, 0])[2]).toBeGreaterThan(0);
});

test('on screen, +X is right, +Y is up, and nearer is a smaller depth', () => {
  const camera = viewProjection({ eye: [0, 10, 10], target: [0, 0, 0], fovY: 0.6 }, 1.6);
  const screen = (p: number[]) => {
    const [x, y, z, w] = point(multiply(camera, itemMatrix({ visual: '', position: [0, 0, 0] })), p);
    return [x! / w!, y! / w!, z! / w!] as const;
  };
  expect(screen([1, 0, 0])[0]).toBeGreaterThan(0);
  expect(screen([0, 1, 0])[1]).toBeGreaterThan(0);
  expect(screen([0, 0, 1])[2]).toBeLessThan(screen([0, 0, -1])[2]);
});

test.each(Object.keys(SHAPES) as (keyof typeof SHAPES)[])('every %s triangle faces outwards, also when turned', (shape) => {
  const { vertices, indices } = modelFromParts([{ shape, size: [1, 2, 3], at: [0, 0, 0], rotate: [1.1, 0.4, -0.7], color: '#ffffff' }]).mesh;
  const stride = VERTEX_LAYOUT.arrayStride;
  const read = (index: number) => [...new Float32Array(vertices, index * stride, 3)] as [number, number, number];
  const normalOf = (index: number) => new Int16Array(vertices, index * stride + 12, 3);
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [read(indices[i]!), read(indices[i + 1]!), read(indices[i + 2]!)];
    const u = b.map((value, k) => value - a[k]!) as typeof a;
    const v = c.map((value, k) => value - a[k]!) as typeof a;
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...face);
    area += size;
    // Triangles that collapse to a line at a pole or a tip face nowhere.
    if (size < 1e-6) continue;
    const normal = normalOf(indices[i]!);
    expect(face[0]! * normal[0]! + face[1]! * normal[1]! + face[2]! * normal[2]!).toBeGreaterThan(0);
  }
  expect(area).toBeGreaterThan(1);
});

test('each look is a draw of its own, so that it can have its own pipeline', () => {
  const builder = new MeshBuilder([0, 3, 3].map((look, i) => ({ ...DEFAULT_MATERIAL, name: `m${i}`, look })));
  [0, 1, 2].forEach((material) => builder.add({ ...SHAPES.box, material }, identity()));
  expect(builder.build().groups.map(({ material }) => material)).toEqual([0, 1]);
});

test('normals turn with a rotated part', () => {
  const turn = fromEuler([0.4, 1.1, -0.3]);
  const builder = new MeshBuilder([DEFAULT_MATERIAL]);
  builder.add({ positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1], indices: [0, 1, 2], material: 0 }, turn);
  const normal = [...new Int16Array(builder.build().vertices).slice(6, 9)].map((value) => value / 32767);
  // The third column of a rotation is where it sends +Z.
  [8, 9, 10].forEach((entry, axis) => expect(normal[axis]).toBeCloseTo(turn[entry]!, 3));
});

test('a vertex between normal and mirrored texture areas is split for the normal map', () => {
  // Two triangles that share the edge x = 0, with u running away from it on both sides.
  const { tangents, origins, indices } = computeTangents(
    [0, 0, 0, 0, 1, 0, 1, 0, 0, -1, 0, 0],
    [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    [0, 1, 0, 0, 1, 1, 1, 1],
    [0, 2, 1, 0, 1, 3],
  );
  expect(origins).toEqual([0, 1, 2, 3, 0, 1]);
  expect(indices).toEqual([0, 2, 1, 4, 5, 3]);
  // Each side points along its own u, and green stays up on both.
  expect([...tangents.slice(0, 4)]).toEqual([1, 0, 0, 1]);
  expect([...tangents.slice(16, 20)].map((value) => value + 0)).toEqual([-1, 0, 0, -1]);
});

test('the glowing heart is measured and written to every material', () => {
  const materials = [DEFAULT_MATERIAL, { ...DEFAULT_MATERIAL, name: HEART_MATERIAL }];
  const builder = new MeshBuilder(materials);
  const raised = identity();
  raised[13] = 1.5;
  builder.add({ ...SHAPES.box, material: 0 }, identity());
  builder.add({ ...SHAPES.sphere, material: 1 }, raised);
  const { heart } = builder.build();
  expect(heart.map((value) => Math.round(value * 1000) / 1000 + 0)).toEqual([0, 1.5, 0, 0.5]);
  const table = encodeMaterials(materials, heart);
  expect([...table.slice(16, 20)]).toEqual([...table.slice(36, 40)]);
  expect(modelFromParts([{ shape: 'box', size: [1, 1, 1], at: [0, 0, 0], color: '#ffffff' }]).mesh.heart).toEqual([0, 0, 0, 0]);
});
