import { expect, test } from 'vitest';
import { itemMatrix, multiply, viewProjection } from './matrix';
import { FLOATS_PER_VERTEX, SHAPES, meshFromParts } from './mesh';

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

test.each(Object.keys(SHAPES) as (keyof typeof SHAPES)[])('every %s triangle faces outwards', (shape) => {
  const { vertices, indices } = meshFromParts([{ shape, size: [1, 2, 3], at: [0, 0, 0], color: '#ffffff' }]);
  const read = (index: number, offset: number) =>
    [0, 1, 2].map((i) => vertices[index * FLOATS_PER_VERTEX + offset + i]!) as [number, number, number];
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [read(indices[i]!, 0), read(indices[i + 1]!, 0), read(indices[i + 2]!, 0)];
    const u = b.map((value, k) => value - a[k]!) as typeof a;
    const v = c.map((value, k) => value - a[k]!) as typeof a;
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...face);
    area += size;
    // Triangles that collapse to a line at a pole or a tip face nowhere.
    if (size < 1e-6) continue;
    const normal = read(indices[i]!, 3);
    expect(face[0]! * normal[0] + face[1]! * normal[1] + face[2]! * normal[2]).toBeGreaterThan(0);
  }
  expect(area).toBeGreaterThan(1);
});
