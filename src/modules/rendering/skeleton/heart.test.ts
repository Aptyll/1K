import { expect, test } from 'vitest';
import { DEFAULT_MATERIAL, HEART_MATERIAL } from '../material';
import { identity } from '../matrix';
import { MeshBuilder, SHAPES } from '../mesh';
import { heartJointOf } from './heart';
import { BYTES_PER_INFLUENCE } from './rig';

test('the heart follows the joint that carries it', () => {
  const materials = [DEFAULT_MATERIAL, { ...DEFAULT_MATERIAL, name: HEART_MATERIAL }];
  const builder = new MeshBuilder(materials);
  builder.add({ ...SHAPES.box, material: 0 }, identity());
  builder.add({ ...SHAPES.box, material: 1 }, identity());
  const mesh = builder.build();
  const influences = new Uint8Array(mesh.origins.length * BYTES_PER_INFLUENCE);
  mesh.origins.forEach((origin, i) => {
    const isHeart = origin >= SHAPES.box.positions.length / 3;
    influences.set(isHeart ? [2, 7, 0, 0, 55, 200, 0, 0] : [3, 0, 0, 0, 255, 0, 0, 0], i * BYTES_PER_INFLUENCE);
  });
  const rig = { jointCount: 8, frameCount: 1, clips: new Map(), matrices: new Float32Array() };
  expect(heartJointOf({ mesh, materials, skeleton: { rig, influences, reach: 1 } })).toBe(7);
  expect(heartJointOf({ mesh, materials })).toBe(0);
});
