import type { ShapePart, Vec3 } from '@contracts';
import { DEFAULT_MATERIAL, HEART_MATERIAL, drawKey } from './material';
import type { Material } from './material';
import { fromEuler, multiply, normalize } from './matrix';
import type { Mat4 } from './matrix';
import type { Skeleton } from './skeleton/rig';
import { computeTangents } from './tangents';

/** Matches `Vertex` in surface.wgsl, at shader locations 0 to 5. */
export const VERTEX_LAYOUT = {
  arrayStride: 48,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' }, // position
    { shaderLocation: 1, offset: 12, format: 'snorm16x4' }, // normal
    { shaderLocation: 2, offset: 20, format: 'snorm16x4' }, // tangent and handedness
    { shaderLocation: 3, offset: 28, format: 'float32x2' }, // uv
    { shaderLocation: 4, offset: 36, format: 'unorm16x4' }, // linear colour
    { shaderLocation: 5, offset: 44, format: 'uint32' }, // material
  ],
} as const satisfies GPUVertexBufferLayout;

export interface Group {
  first: number;
  count: number;
  /** Any material of the run. */
  material: number;
  /** The one version of the model that it belongs to. Without it, every version has it. */
  level?: number;
}

export interface Mesh {
  vertices: ArrayBuffer;
  indices: Uint32Array<ArrayBuffer>;
  /** For each vertex, its place in the order they were added. Normal maps can split a vertex in two. */
  origins: Uint32Array;
  /** Runs of indices that are drawn with one set of textures. */
  groups: readonly Group[];
  /** Around the model's origin, in metres. */
  radius: number;
  /** Diameter of the full version around the middle of its box, in metres. The export measures the same. */
  size: number;
  /** Centre and radius of the glowing heart, or zeros. */
  heart: readonly [x: number, y: number, z: number, radius: number];
}

export function positionOf({ vertices }: Mesh, vertex: number): Vec3 {
  const [x, y, z] = new Float32Array(vertices, vertex * VERTEX_LAYOUT.arrayStride, 3);
  return [x!, y!, z!];
}

/** A mesh with the materials it points to. */
export interface Model {
  mesh: Mesh;
  materials: readonly Material[];
  images: readonly { bytes: Uint8Array<ArrayBuffer>; type: string }[];
  /** For a model with simpler versions, when to change to each. See `levelFor`. */
  levelLimits?: readonly number[];
  /** Only on models that can move. */
  skeleton?: Skeleton;
}

export interface Geometry {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  indices: ArrayLike<number>;
  uvs?: ArrayLike<number>;
  /** Linear, with 3 or 4 values for each vertex. */
  colors?: ArrayLike<number>;
  /** Index into the materials of the model. */
  material: number;
}

interface Chunk {
  positions: Float32Array;
  normals: Float32Array;
  tangents?: Float32Array;
  origins: ArrayLike<number>;
  firstOrigin: number;
  firstVertex: number;
  source: Geometry;
  level?: number;
}

function boxOf(chunks: readonly Chunk[]): { middle: Vec3; width: number } {
  if (!chunks.length) return { middle: [0, 0, 0], width: 0 };
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of chunks) {
    positions.forEach((value, i) => {
      low[i % 3] = Math.min(low[i % 3]!, value);
      high[i % 3] = Math.max(high[i % 3]!, value);
    });
  }
  const middle = (k: number) => (low[k]! + high[k]!) / 2;
  return { middle: [middle(0), middle(1), middle(2)], width: high[0]! - low[0]! };
}

/** Diameter of a sphere around the middle of the box. */
function sizeOf(chunks: readonly Chunk[]): number {
  const [x, y, z] = boxOf(chunks).middle;
  let radius = 0;
  for (const { positions } of chunks) {
    for (let i = 0; i < positions.length; i += 3) {
      radius = Math.max(radius, Math.hypot(positions[i]! - x, positions[i + 1]! - y, positions[i + 2]! - z));
    }
  }
  return radius * 2;
}

/** Gathers triangles from several sources into one mesh. */
export class MeshBuilder {
  private chunks: Chunk[] = [];
  private triangles = new Map<string, { material: number; level?: number; indices: number[] }>();
  private added = 0;
  private count = 0;

  constructor(private readonly materials: readonly Material[]) {}

  /** Leave out `level` for something that every version of the model has. */
  add(source: Geometry, m: Mat4, level?: number): void {
    const material = this.materials[source.material]!;
    const count = source.positions.length / 3;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    // The cofactor matrix keeps normals perpendicular under uneven scaling.
    const c = [
      m[5]! * m[10]! - m[6]! * m[9]!, m[6]! * m[8]! - m[4]! * m[10]!, m[4]! * m[9]! - m[5]! * m[8]!,
      m[9]! * m[2]! - m[10]! * m[1]!, m[10]! * m[0]! - m[8]! * m[2]!, m[8]! * m[1]! - m[9]! * m[0]!,
      m[1]! * m[6]! - m[2]! * m[5]!, m[2]! * m[4]! - m[0]! * m[6]!, m[0]! * m[5]! - m[1]! * m[4]!,
    ] as const;
    const mirrored = m[0]! * c[0] + m[4]! * c[3] + m[8]! * c[6] < 0;
    const sign = mirrored ? -1 : 1;
    for (let i = 0; i < count * 3; i += 3) {
      const [x, y, z] = [source.positions[i]!, source.positions[i + 1]!, source.positions[i + 2]!];
      const [nx, ny, nz] = [source.normals[i]!, source.normals[i + 1]!, source.normals[i + 2]!];
      positions[i] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
      positions[i + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
      positions[i + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
      normals.set(
        normalize([
          sign * (c[0] * nx + c[3] * ny + c[6] * nz),
          sign * (c[1] * nx + c[4] * ny + c[7] * nz),
          sign * (c[2] * nx + c[5] * ny + c[8] * nz),
        ]),
        i,
      );
    }
    let indices = Array.from(source.indices);
    if (mirrored) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2]!, indices[i + 1]!];

    let origins: ArrayLike<number> = Array.from({ length: count }, (_, i) => i);
    let tangents: Float32Array | undefined;
    if (material.textures.normal && source.uvs) ({ tangents, origins, indices } = computeTangents(positions, normals, source.uvs, indices));

    this.chunks.push({ positions, normals, tangents, origins, firstOrigin: this.added, firstVertex: this.count, source, level });
    const key = `${level} ${drawKey(material)}`;
    const group = this.triangles.get(key) ?? { material: source.material, level, indices: [] };
    this.triangles.set(key, group);
    for (const index of indices) group.indices.push(this.count + index);
    this.added += count;
    this.count += origins.length;
  }

  build(): Mesh {
    const vertices = new ArrayBuffer(this.count * VERTEX_LAYOUT.arrayStride);
    const floats = new Float32Array(vertices);
    const signed = new Int16Array(vertices);
    const unsigned = new Uint16Array(vertices);
    const whole = new Uint32Array(vertices);
    const allOrigins = new Uint32Array(this.count);
    let radius = 0;
    for (const { positions, normals, tangents, origins, firstOrigin, firstVertex, source } of this.chunks) {
      const channels = source.colors ? source.colors.length / (source.positions.length / 3) : 0;
      for (let i = 0; i < origins.length; i++) {
        const from = origins[i]!;
        const word = ((firstVertex + i) * VERTEX_LAYOUT.arrayStride) / 4;
        allOrigins[firstVertex + i] = firstOrigin + from;
        for (let k = 0; k < 3; k++) {
          floats[word + k] = positions[from * 3 + k]!;
          signed[word * 2 + 6 + k] = Math.round(normals[from * 3 + k]! * 32767);
        }
        radius = Math.max(radius, Math.hypot(positions[from * 3]!, positions[from * 3 + 1]!, positions[from * 3 + 2]!));
        for (let k = 0; k < 4; k++) {
          signed[word * 2 + 10 + k] = Math.round((tangents?.[i * 4 + k] ?? 0) * 32767);
          const color = k < channels ? source.colors![from * channels + k]! : 1;
          unsigned[word * 2 + 18 + k] = Math.round(Math.min(1, Math.max(0, color)) * 65535);
        }
        floats[word + 7] = source.uvs?.[from * 2] ?? 0;
        floats[word + 8] = source.uvs?.[from * 2 + 1] ?? 0;
        whole[word + 11] = source.material;
      }
    }

    const groups: Group[] = [];
    const total = [...this.triangles.values()].reduce((sum, group) => sum + group.indices.length, 0);
    const indices = new Uint32Array(total);
    let first = 0;
    for (const group of this.triangles.values()) {
      indices.set(group.indices, first);
      groups.push({ first, count: group.indices.length, material: group.material, level: group.level });
      first += group.indices.length;
    }
    const full = this.chunks.filter(({ level }) => !level);
    const hearts = boxOf(full.filter(({ source }) => this.materials[source.material]!.name === HEART_MATERIAL));
    return { vertices, indices, origins: allOrigins, groups, radius, size: sizeOf(full), heart: [...hearts.middle, hearts.width / 2] };
  }
}

interface Shape {
  positions: number[];
  normals: number[];
  indices: number[];
}

/** A unit-sized shape turned around Y, from rings of [radius, y, normalOut, normalUp]. */
function lathe(rings: readonly (readonly [number, number, number, number])[], segments: number): Shape {
  const shape: Shape = { positions: [], normals: [], indices: [] };
  for (const [radius, y, out, up] of rings) {
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      shape.positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      shape.normals.push(Math.cos(angle) * out, up, Math.sin(angle) * out);
    }
  }
  const stride = segments + 1;
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = ring * stride + i;
      shape.indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  return shape;
}

function box(): Shape {
  const shape: Shape = { positions: [], normals: [], indices: [] };
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const first = shape.positions.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const corner = [0, 0, 0];
        corner[axis] = sign / 2;
        corner[(axis + 1) % 3] = (u * sign) / 2;
        corner[(axis + 2) % 3] = v / 2;
        const normal = [0, 0, 0];
        normal[axis] = sign;
        shape.positions.push(...corner);
        shape.normals.push(...normal);
      }
      shape.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  return shape;
}

const SPHERE_RINGS = 10;
export const SHAPES: Record<ShapePart['shape'], Shape> = {
  box: box(),
  sphere: lathe(
    Array.from({ length: SPHERE_RINGS + 1 }, (_, i) => {
      const angle = -Math.PI / 2 + (i / SPHERE_RINGS) * Math.PI;
      return [Math.cos(angle) / 2, Math.sin(angle) / 2, Math.cos(angle), Math.sin(angle)] as const;
    }),
    18,
  ),
  cylinder: lathe([[0, -0.5, 0, -1], [0.5, -0.5, 0, -1], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 0], [0.5, 0.5, 0, 1], [0, 0.5, 0, 1]], 20),
  cone: lathe([[0, -0.5, 0, -1], [0.5, -0.5, 0, -1], [0.5, -0.5, 0.894, 0.447], [0, 0.5, 0.894, 0.447]], 20),
};

/** '#rrggbb' in sRGB to linear RGB. */
export function linearColor(hex: string): Vec3 {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`"${hex}" is not a #rrggbb colour`);
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

export function modelFromParts(parts: readonly ShapePart[]): Model {
  const materials = parts.map(({ color, glow = 0 }): Material => {
    const [r, g, b] = linearColor(color);
    return { ...DEFAULT_MATERIAL, color: [r, g, b, 1], emission: [r * glow, g * glow, b * glow] };
  });
  const builder = new MeshBuilder(materials);
  parts.forEach(({ shape, size, at, rotate }, material) => {
    const scaling = new Float32Array([size[0], 0, 0, 0, 0, size[1], 0, 0, 0, 0, size[2], 0, 0, 0, 0, 1]);
    const matrix = multiply(fromEuler(rotate ?? [0, 0, 0]), scaling);
    matrix.set(at, 12);
    builder.add({ ...SHAPES[shape], material }, matrix);
  });
  return { mesh: builder.build(), materials, images: [] };
}
