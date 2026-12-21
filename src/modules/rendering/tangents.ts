/**
 * Works out which way each texture runs across the surface, which a normal map
 * needs. It follows the same steps as MikkTSpace, the standard Blender bakes with:
 * each corner's direction is flattened onto the vertex normal and weighted by its angle.
 *
 * A vertex shared by normal and mirrored texture areas needs two answers, so it
 * is split. `origins` gives the input vertex of each output vertex, `indices` the
 * triangles that use them, and `tangents` x, y, z and handedness for each.
 */
export function computeTangents(
  positions: ArrayLike<number>,
  normals: ArrayLike<number>,
  uvs: ArrayLike<number>,
  triangles: ArrayLike<number>,
): { tangents: Float32Array; origins: number[]; indices: number[] } {
  const count = positions.length / 3;
  const origins = Array.from({ length: count }, (_, i) => i);
  const indices = Array.from(triangles);
  const handedness: number[] = new Array(count).fill(0);
  const twin = new Map<number, number>();
  const sums: number[] = new Array(count * 3).fill(0);

  const edge = (from: number, to: number) => [
    positions[to * 3]! - positions[from * 3]!,
    positions[to * 3 + 1]! - positions[from * 3 + 1]!,
    positions[to * 3 + 2]! - positions[from * 3 + 2]!,
  ] as const;

  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t]!, indices[t + 1]!, indices[t + 2]!] as const;
    const [a, b, c] = corners;
    const e1 = edge(a, b);
    const e2 = edge(a, c);
    const du1 = uvs[b * 2]! - uvs[a * 2]!;
    const du2 = uvs[c * 2]! - uvs[a * 2]!;
    const dv1 = uvs[b * 2 + 1]! - uvs[a * 2 + 1]!;
    const dv2 = uvs[c * 2 + 1]! - uvs[a * 2 + 1]!;
    const area = du1 * dv2 - du2 * dv1;
    if (Math.abs(area) < 1e-20) continue;
    // glTF counts v downwards and normal maps point green upwards, so the sign is the opposite of the area's.
    const hand = area > 0 ? -1 : 1;
    const direction = [0, 1, 2].map((k) => (e1[k]! * dv2 - e2[k]! * dv1) * Math.sign(area));

    corners.forEach((vertex, corner) => {
      let target = vertex;
      if (handedness[vertex] === 0) handedness[vertex] = hand;
      else if (handedness[vertex] !== hand) {
        target = twin.get(vertex) ?? origins.length;
        if (target === origins.length) {
          twin.set(vertex, target);
          origins.push(vertex);
          handedness.push(hand);
          sums.push(0, 0, 0);
        }
        indices[t + corner] = target;
      }
      const n = [normals[vertex * 3]!, normals[vertex * 3 + 1]!, normals[vertex * 3 + 2]!] as const;
      const along = direction[0]! * n[0] + direction[1]! * n[1] + direction[2]! * n[2];
      const flat = direction.map((value, k) => value - along * n[k]!);
      const length = Math.hypot(...flat);
      if (length < 1e-20) return;
      const p = edge(vertex, corners[(corner + 1) % 3]!);
      const q = edge(vertex, corners[(corner + 2) % 3]!);
      const cosine = (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (Math.hypot(...p) * Math.hypot(...q) || 1);
      const weight = Math.acos(Math.min(1, Math.max(-1, cosine))) / length;
      for (let k = 0; k < 3; k++) sums[target * 3 + k]! += flat[k]! * weight;
    });
  }

  const tangents = new Float32Array(origins.length * 4);
  for (let i = 0; i < origins.length; i++) {
    const length = Math.hypot(sums[i * 3]!, sums[i * 3 + 1]!, sums[i * 3 + 2]!) || 1;
    for (let k = 0; k < 3; k++) tangents[i * 4 + k] = sums[i * 3 + k]! / length;
    tangents[i * 4 + 3] = handedness[i] || 1;
  }
  return { tangents, origins, indices };
}
