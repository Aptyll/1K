import { HEART_MATERIAL } from '../material';
import { VERTEX_LAYOUT } from '../mesh';
import type { Model } from '../mesh';
import { BYTES_PER_INFLUENCE } from './rig';

/** The joint that carries a model's glowing heart, or 0 if it has none. */
export function heartJointOf({ mesh, materials, skeleton }: Pick<Model, 'mesh' | 'materials' | 'skeleton'>): number {
  if (!skeleton) return 0;
  const words = VERTEX_LAYOUT.arrayStride / 4;
  const vertices = new Uint32Array(mesh.vertices);
  const vertex = mesh.origins.findIndex((_, i) => materials[vertices[i * words + 11]!]!.name === HEART_MATERIAL);
  if (vertex < 0) return 0;
  const influence = skeleton.influences.subarray(vertex * BYTES_PER_INFLUENCE, (vertex + 1) * BYTES_PER_INFLUENCE);
  const weights = influence.subarray(4);
  return influence[weights.indexOf(Math.max(...weights))]!;
}
