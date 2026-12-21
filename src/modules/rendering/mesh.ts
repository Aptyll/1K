import type { ShapePart, Vec3 } from '@contracts';
import { fromEuler, multiply, normalize } from './matrix';
import type { Mat4 } from './matrix';

/** Position, normal, linear colour and emitted light: 12 floats. */
export const FLOATS_PER_VERTEX = 12;

export interface Mesh {
  vertices: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
}

/** Gathers triangles from several sources into one mesh. */
export class MeshBuilder {
  private vertices: number[] = [];
  private indices: number[] = [];

  add(
    positions: ArrayLike<number>,
    normals: ArrayLike<number>,
    indices: ArrayLike<number>,
    m: Mat4,
    color: Vec3,
    emission: Vec3,
  ): void {
    const first = this.vertices.length / FLOATS_PER_VERTEX;
    // The cofactor matrix keeps normals perpendicular under uneven scaling.
    const c = [
      m[5]! * m[10]! - m[6]! * m[9]!, m[6]! * m[8]! - m[4]! * m[10]!, m[4]! * m[9]! - m[5]! * m[8]!,
      m[9]! * m[2]! - m[10]! * m[1]!, m[10]! * m[0]! - m[8]! * m[2]!, m[8]! * m[1]! - m[9]! * m[0]!,
      m[1]! * m[6]! - m[2]! * m[5]!, m[2]! * m[4]! - m[0]! * m[6]!, m[0]! * m[5]! - m[1]! * m[4]!,
    ] as const;
    const mirrored = m[0]! * c[0] + m[4]! * c[3] + m[8]! * c[6] < 0;
    const sign = mirrored ? -1 : 1;
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i]!, positions[i + 1]!, positions[i + 2]!];
      const [nx, ny, nz] = [normals[i]!, normals[i + 1]!, normals[i + 2]!];
      const normal = normalize([
        sign * (c[0] * nx + c[1] * ny + c[2] * nz),
        sign * (c[3] * nx + c[4] * ny + c[5] * nz),
        sign * (c[6] * nx + c[7] * ny + c[8] * nz),
      ]);
      this.vertices.push(
        m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
        m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
        m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
        ...normal, ...color, ...emission,
      );
    }
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, d] = [first + indices[i]!, first + indices[i + 1]!, first + indices[i + 2]!];
      this.indices.push(a, mirrored ? d : b, mirrored ? b : d);
    }
  }

  build(): Mesh {
    return { vertices: new Float32Array(this.vertices), indices: new Uint32Array(this.indices) };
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

export function meshFromParts(parts: readonly ShapePart[]): Mesh {
  const builder = new MeshBuilder();
  for (const { shape, size, at, rotate, color, glow = 0 } of parts) {
    const { positions, normals, indices } = SHAPES[shape];
    const scaling = new Float32Array([size[0], 0, 0, 0, 0, size[1], 0, 0, 0, 0, size[2], 0, 0, 0, 0, 1]);
    const matrix = multiply(fromEuler(rotate ?? [0, 0, 0]), scaling);
    matrix.set(at, 12);
    const base = linearColor(color);
    builder.add(positions, normals, indices, matrix, base, [base[0] * glow, base[1] * glow, base[2] * glow]);
  }
  return builder.build();
}
