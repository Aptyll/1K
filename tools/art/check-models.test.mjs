import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkModel, checkRepoModel, imageSize, readGlb, repoModels } from './check-models.mjs';

const SAMPLE = readFileSync(new URL('../../src/modules/export-check/content/export-check/export-check.glb', import.meta.url));

/** The sample with its description changed. */
function changed(change) {
  const { gltf, binary } = readGlb(SAMPLE);
  change(gltf);
  const text = Buffer.from(JSON.stringify(gltf));
  const json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]);
  const header = Buffer.alloc(20);
  header.write('glTF', 0, 'latin1');
  header.writeUInt32LE(json.length, 12);
  return Buffer.concat([header, json, Buffer.alloc(8), binary]);
}
const problems = (change, kind = 'unit') => checkModel(changed(change), kind).errors.join('\n');
const fullNode = (gltf) => gltf.nodes.find((node) => node.extensions?.MSFT_lod);

test.each(repoModels())('$file follows the rules', (model) => {
  expect(checkRepoModel(model).errors).toEqual([]);
});

test('a good model has no errors', () => {
  expect(problems(() => {})).toBe('');
});

test('scale and origin mistakes are explained', () => {
  const root = (gltf) => gltf.nodes[gltf.scenes[0].nodes[0]];
  expect(problems((gltf) => (root(gltf).scale = [100, 100, 100]))).toContain('modelled in metres');
  expect(problems((gltf) => (root(gltf).translation = [0, -0.5, 0]))).toContain('into the ground');
});

test('clip names and loops are checked', () => {
  expect(problems((gltf) => (gltf.animations[0].name = 'Walk.001'))).toContain('Clip "Walk.001" must be called');
  // An attack ends in another pose than it starts, once its last keys are cut off.
  const cut = (gltf, name) => {
    const clip = gltf.animations.find((animation) => animation.name === 'attack');
    for (const { input, output } of clip.samplers) {
      gltf.accessors[output] = { ...gltf.accessors[output], count: Math.ceil(gltf.accessors[output].count / 2) };
      gltf.accessors[input] = { ...gltf.accessors[input], count: Math.ceil(gltf.accessors[input].count / 2) };
    }
    gltf.animations = [{ ...clip, name }];
  };
  expect(problems((gltf) => cut(gltf, 'attack'))).toBe('');
  expect(problems((gltf) => cut(gltf, 'idle'))).toContain('must end on the pose it starts with');
});

test('triangle limits grow with height', () => {
  const triple = (gltf) => {
    for (const { indices } of gltf.meshes[fullNode(gltf).mesh].primitives) gltf.accessors[indices].count *= 3;
  };
  expect(problems(triple)).toContain('has at most 3000');
  expect(problems(triple, 'building')).toBe('');
});

test('distance versions must get simpler', () => {
  expect(problems((gltf) => fullNode(gltf).extensions.MSFT_lod.ids.reverse())).toContain('simpler than the one before');
});

test('extensions that the game cannot read are refused', () => {
  expect(problems((gltf) => (gltf.extensionsRequired = ['KHR_draco_mesh_compression']))).toContain('KHR_draco_mesh_compression');
});

test('image sizes are read from PNG, JPEG and WebP', () => {
  const png = Buffer.alloc(32);
  png.writeUInt32BE(0x89504e47, 0);
  png.writeUInt32BE(512, 16);
  png.writeUInt32BE(256, 20);
  expect(imageSize(png)).toEqual([512, 256]);
  // Start of image, a 4 byte segment to skip, then a frame header.
  expect(imageSize(Buffer.from('ffd8ffe000040000ffc0001108010002000300000000', 'hex'))).toEqual([512, 256]);
  const webp = Buffer.alloc(32);
  webp.write('RIFF', 0, 'latin1');
  webp.write('WEBPVP8 ', 8, 'latin1');
  webp.writeUInt16LE(512, 26);
  webp.writeUInt16LE(256, 28);
  expect(imageSize(webp)).toEqual([512, 256]);
  expect(imageSize(Buffer.from('plain text'))).toBeUndefined();
});
