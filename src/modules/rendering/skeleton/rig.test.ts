import { expect, test, vi } from 'vitest';
import type { Gltf, OpenedGlb } from '../gltf';
import { multiply, fromTranslationRotationScale } from '../matrix';
import { BYTES_PER_JOB, writeJob } from './poser';
import { BYTES_PER_INFLUENCE, FLOATS_PER_JOINT, RigBuilder, invertAffine } from './rig';
import type { Rig } from './rig';

const bindAt = (x: number, y: number, z: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1];

/** Two bones, one metre apart, and a loose part. `move` lifts the upper bone 2 m over one second. */
const DATA = [
  new Float32Array([...bindAt(0, 0, 0), ...bindAt(0, 1, 0)]),
  // The clip starts late, as Blender's do.
  new Float32Array([0.5, 1.5]),
  new Float32Array([0, 1, 0, 0, 3, 0]),
];
const createFile = (overrides: Partial<Gltf> = {}): OpenedGlb => ({
  gltf: {
    // Children come before their parents, as Blender writes them.
    nodes: [
      { name: 'upper', translation: [0, 1, 0], children: [2] },
      { name: 'lower', children: [0] },
      { name: 'badge', translation: [0, 0.5, 0] },
      { name: 'stand' },
    ],
    skins: [{ joints: [1, 0], inverseBindMatrices: 0 }],
    animations: [{ name: 'move', channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }], samplers: [{ input: 1, output: 2 }] }],
    ...overrides,
  },
  read: (accessor) => DATA[accessor]!,
  bytes: () => new Uint8Array(),
});

function posed(rig: Rig, frame: number, joint: number, [x, y, z]: [number, number, number]): number[] {
  const m = rig.matrices.subarray((frame * rig.jointCount + joint) * FLOATS_PER_JOINT);
  return [0, 4, 8].map((row) => m[row]! * x + m[row + 1]! * y + m[row + 2]! * z + m[row + 3]!);
}

test('skinned vertices and loose parts follow their bones through a clip', () => {
  const builder = RigBuilder.for(createFile())!;
  builder.addSkinned(0, [1, 0, 0, 0], [1, 0, 0, 0]);
  builder.addRigid(2, 1);
  builder.addRigid(3, 1);
  // The mesh put the badge first, and split the stand's vertex in two.
  const { rig, influences, reach } = builder.build(new Uint32Array([1, 0, 2, 2]), () => [0, 1.5, 0]);
  const [badge, upper, stand, standAgain] = [0, 1, 2, 3].map((vertex) => influences[vertex * BYTES_PER_INFLUENCE]!);
  expect(standAgain).toBe(stand);
  // 1.5 m high at rest, and lifted 2 m by the clip.
  expect(reach).toBeCloseTo(3.5);
  expect(rig.jointCount).toBe(3);

  const move = rig.clips.get('move')!;
  expect(move).toEqual({ firstFrame: 1, steps: 60, seconds: 1 });
  const middle = move.firstFrame + 30;
  expect(posed(rig, 0, upper!, [1, 1, 0])).toEqual([1, 1, 0]);
  expect(posed(rig, middle, upper!, [1, 1, 0])).toEqual([1, 2, 0]);
  expect(posed(rig, middle, badge!, [0, 1.5, 0])).toEqual([0, 2.5, 0]);
  expect(posed(rig, middle, stand!, [0, 1.5, 0])).toEqual([0, 1.5, 0]);
  expect(posed(rig, move.firstFrame + move.steps, upper!, [0, 1, 0])).toEqual([0, 3, 0]);
});

test('weights always add up, and bones without vertices are left out', () => {
  const builder = RigBuilder.for(createFile())!;
  builder.addSkinned(0, [0, 1, 1, 0], [0.4, 0.4, 0.4, 0]);
  const { influences } = builder.build(new Uint32Array([0]), () => [0, 0, 0]);
  expect(influences).toHaveLength(BYTES_PER_INFLUENCE);
  expect(influences.slice(4).reduce((sum, weight) => sum + weight, 0)).toBe(255);
  const onlyLower = RigBuilder.for(createFile())!;
  onlyLower.addSkinned(0, [0, 1, 0, 0], [1, 0, 0, 0]);
  expect(onlyLower.build(new Uint32Array([0]), () => [0, 0, 0]).rig.jointCount).toBe(1);
});

test('mistakes in a file are explained', () => {
  expect(RigBuilder.for(createFile({ skins: [], animations: [] }))).toBeNull();
  expect(() => RigBuilder.for(createFile())!.addSkinned(0, [0, 0, 0, 0], [0, 0, 0, 0])).toThrow('follow no bone');
  const { gltf } = createFile();
  expect(() => RigBuilder.for(createFile({ animations: [...gltf.animations!, ...gltf.animations!] }))).toThrow('two clips called "move"');
  const flat = { ...gltf.nodes![0]!, scale: [0, 0, 0] as const };
  expect(() => RigBuilder.for(createFile({ nodes: [flat, ...gltf.nodes!.slice(1)] }))!.addRigid(0, 1)).toThrow('"upper" has no size');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  RigBuilder.for(createFile({ animations: [{ ...gltf.animations![0]!, name: 'Move.001' }] }));
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('"Move.001" is not used'));
});

test('an inverse undoes moves, turns and uneven or mirrored scales', () => {
  const matrix = fromTranslationRotationScale([1, 2, 3], [0.5, 0.5, 0.5, 0.5], [2, -1, 0.5]);
  const back = [...multiply(invertAffine(matrix)!, matrix)];
  expect(back).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].map((value) => expect.closeTo(value, 5)));
});

test('a pose names its two baked frames and shares its weight with the clip being left', () => {
  const rig = {
    firstMatrix: 1000,
    jointCount: 10,
    clips: new Map([
      ['move', { firstFrame: 1, steps: 60, seconds: 1 }],
      ['attack', { firstFrame: 62, steps: 30, seconds: 0.5 }],
    ] as const),
  };
  const job = new DataView(new ArrayBuffer(BYTES_PER_JOB));
  const moment = (at: number) => [job.getUint32(at, true), job.getUint32(at + 4, true), job.getFloat32(at + 8, true), job.getFloat32(at + 12, true)];

  writeJob(job, 0, rig, { clip: { name: 'move', seconds: 2.0125 }, clipFrom: { name: 'attack', seconds: 9, weight: 0.25 } }, 70);
  expect(moment(0)).toEqual([1010, 1020, expect.closeTo(0.75, 4), 0.75]);
  // Held on the last frame.
  expect(moment(16)).toEqual([1910, 1920, 1, 0.25]);
  // The count is the last thing in a job. A gap after it would shift every later job.
  expect([job.getUint32(32, true), job.getUint32(BYTES_PER_JOB - 4, true)]).toEqual([70, 10]);

  writeJob(job, 0, rig, { clip: { name: 'death', seconds: 1 } }, 0);
  expect(moment(0)).toEqual([1000, 1000, 0, 1]);
  expect(moment(16)[3]).toBe(0);
});
