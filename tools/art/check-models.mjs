/**
 * Checks .glb models against CONTRIBUTING.md and limits.json.
 *
 *   node tools/art/check-models.mjs                       every model in the repo
 *   node tools/art/check-models.mjs --kind unit <file>    one file, wherever it is
 *
 * The exporter runs this on each file it writes, and `npm run check` runs it on every committed model.
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
export const LIMITS = JSON.parse(readFileSync(path.join(HERE, 'limits.json'), 'utf8'));

/** What src/modules/rendering reads. */
const READ_EXTENSIONS = ['KHR_materials_emissive_strength', 'KHR_texture_transform', 'KHR_mesh_quantization', 'EXT_texture_webp'];
const TRIANGLES = 4;
const FLOAT = 5126;
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** How far below or above the ground the lowest point of a model may be, in metres. */
const GROUND_TOLERANCE = 0.05;
/** Largest difference between the first and last key of a looping clip. */
const LOOP_TOLERANCE = 0.01;

/** Splits a .glb into its description and its binary data. */
export function readGlb(file) {
  if (file.length < 20 || file.toString('latin1', 0, 4) !== 'glTF') throw new Error('not a .glb file');
  const jsonLength = file.readUInt32LE(12);
  return { gltf: JSON.parse(file.toString('utf8', 20, 20 + jsonLength)), binary: file.subarray(28 + jsonLength) };
}

/** Width and height of a PNG, JPEG or WebP, or undefined for anything else. */
export function imageSize(data) {
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) return [data.readUInt32BE(16), data.readUInt32BE(20)];
  if (data.length > 30 && data.toString('latin1', 8, 12) === 'WEBP') {
    const form = data.toString('latin1', 12, 16);
    if (form === 'VP8 ') return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
    if (form === 'VP8X') return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
    if (form === 'VP8L') return [(data.readUInt32LE(21) & 0x3fff) + 1, ((data.readUInt32LE(21) >> 14) & 0x3fff) + 1];
  }
  if (data.length < 4 || data.readUInt16BE(0) !== 0xffd8) return undefined;
  for (let at = 2; at + 9 < data.length; at += 2 + data.readUInt16BE(at + 2)) {
    const marker = data[at + 1];
    const isFrameHeader = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrameHeader) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
  }
  return undefined;
}

function nodeMatrix({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) {
  if (matrix) return matrix;
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    ...t, 1,
  ];
}

const multiply = (a, b) =>
  Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0));

/**
 * @param {Buffer} file
 * @param {string} kind a VisualKind
 * @param {string[]} [materialNames] names that have a look in the game; others get a warning
 * @returns {{ errors: string[], warnings: string[], summary: string }}
 */
export function checkModel(file, kind, materialNames) {
  const errors = [];
  const warnings = [];
  const result = (summary = '') => ({ errors, warnings, summary });
  const limits = LIMITS.kinds[kind];
  if (!limits) {
    errors.push(`"${kind}" is not a kind. Use ${Object.keys(LIMITS.kinds).join(', ')}.`);
    return result();
  }
  let glb;
  try {
    glb = readGlb(file);
  } catch (error) {
    errors.push(`It cannot be read: ${error.message}.`);
    return result();
  }
  const { gltf, binary } = glb;
  const { nodes = [], meshes = [], materials = [], accessors = [], bufferViews = [], images = [], animations = [] } = gltf;

  const megabytes = file.length / 1024 ** 2;
  if (megabytes > LIMITS.failAtMegabytes) errors.push(`It is ${megabytes.toFixed(1)} MB. The most a model may be is ${LIMITS.failAtMegabytes} MB.`);
  else if (megabytes > limits.megabytes) warnings.push(`It is ${megabytes.toFixed(1)} MB. Aim for under ${limits.megabytes} MB for a ${kind}.`);
  const unread = (gltf.extensionsRequired ?? []).filter((name) => !READ_EXTENSIONS.includes(name));
  if (unread.length) errors.push(`It needs ${unread.join(', ')}, which the game does not read.`);

  // What the game shows: everything in the default scene, in the rest pose.
  const trianglesOf = (mesh) =>
    meshes[mesh].primitives.reduce((sum, { attributes, indices }) => sum + accessors[indices ?? attributes.POSITION].count / 3, 0);
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  let levels = [];
  const usedMaterials = new Set();
  function visit(index, parent) {
    const node = nodes[index];
    const world = multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      triangles += trianglesOf(node.mesh);
      for (const { attributes, material, mode = TRIANGLES } of meshes[node.mesh].primitives) {
        if (mode !== TRIANGLES) errors.push(`"${node.name}" has loose edges or points. Delete them.`);
        if (attributes.NORMAL === undefined) errors.push(`"${node.name}" has no normals.`);
        if (attributes.JOINTS_1 !== undefined) errors.push(`"${node.name}" has more than 4 bones on a vertex.`);
        if (material === undefined) errors.push(`"${node.name}" has faces without a material.`);
        else usedMaterials.add(material);
        const { min, max } = accessors[attributes.POSITION];
        for (let corner = 0; corner < 8; corner++) {
          const point = [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? max : min)[axis]);
          for (let axis = 0; axis < 3; axis++) {
            const value = world[axis] * point[0] + world[4 + axis] * point[1] + world[8 + axis] * point[2] + world[12 + axis];
            low[axis] = Math.min(low[axis], value);
            high[axis] = Math.max(high[axis], value);
          }
        }
      }
      const simpler = node.extensions?.MSFT_lod?.ids;
      if (simpler) levels = [node.mesh, ...simpler.map((id) => nodes[id].mesh)].map(trianglesOf);
    }
    for (const child of node.children ?? []) visit(child, world);
  }
  for (const root of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) visit(root, nodeMatrix({}));
  if (!triangles) {
    errors.push('It contains no triangles.');
    return result();
  }

  const [width, height, depth] = [0, 1, 2].map((axis) => high[axis] - low[axis]);
  const { most } = limits.triangles.find(({ upToMetres }) => height <= upToMetres) ?? limits.triangles.at(-1);
  if (triangles > most * LIMITS.failAtTimesTriangles) errors.push(`It has ${triangles} triangles. At ${height.toFixed(1)} m tall, a ${kind} has at most ${most}.`);
  else if (triangles > most) warnings.push(`It has ${triangles} triangles. At ${height.toFixed(1)} m tall, aim for under ${most}.`);
  if (levels.some((count, i) => i > 0 && count >= levels[i - 1])) errors.push(`Each distance version must be simpler than the one before: ${levels.join(', ')}.`);

  // Scale and origin.
  if (height < limits.height[0] || height > limits.height[1]) {
    errors.push(`It is ${height.toFixed(2)} m tall. A ${kind} is between ${limits.height.join(' and ')} m. Is it modelled in metres?`);
  }
  if (kind === 'unit' || kind === 'building') {
    if (low[1] < -GROUND_TOLERANCE) errors.push(`It reaches ${(-low[1]).toFixed(2)} m into the ground. Its lowest point belongs at height 0.`);
    else if (low[1] > GROUND_TOLERANCE) warnings.push(`It floats ${low[1].toFixed(2)} m above the ground. That is right only if it hovers.`);
    for (const [axis, size, name] of [[0, width, 'sideways'], [2, depth, 'front to back']]) {
      const offset = (low[axis] + high[axis]) / 2;
      if (Math.abs(offset) > size * 0.25) warnings.push(`Its middle is ${Math.abs(offset).toFixed(2)} m off the origin (${name}).`);
    }
  }

  for (const index of usedMaterials) {
    const { name = '', alphaMode = 'OPAQUE' } = materials[index];
    if (alphaMode === 'BLEND') warnings.push(`Material "${name}" is see-through, so every copy is a draw of its own. Use it rarely.`);
    if (materialNames && !materialNames.includes(name.replace(/\.\d+$/, ''))) {
      warnings.push(`Material "${name}" has no special look in the game, so it gets the standard one.`);
    }
  }

  let largest = 0;
  for (const { name = 'unnamed', uri, bufferView } of images) {
    const view = bufferViews[bufferView];
    const size = view && imageSize(binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
    if (uri !== undefined || !size) {
      errors.push(`Texture "${name}" must be a WebP, PNG or JPEG inside the .glb.`);
      continue;
    }
    largest = Math.max(largest, ...size);
    if (size[0] !== size[1] || !Number.isInteger(Math.log2(size[0])) || size[0] > limits.texture) {
      errors.push(`Texture "${name}" is ${size.join('x')}. Use a square power of two, up to ${limits.texture} for a ${kind}.`);
    }
  }

  const clips = animations.map(({ name = 'unnamed' }) => name);
  for (const [index, name] of clips.entries()) {
    if (!LIMITS.clips.includes(name)) errors.push(`Clip "${name}" must be called ${LIMITS.clips.join(', ')}.`);
    if (clips.indexOf(name) !== index) errors.push(`There are two clips called "${name}".`);
    if (LIMITS.loopingClips.includes(name) && !loops(animations[index])) {
      errors.push(`Clip "${name}" repeats, so it must end on the pose it starts with.`);
    }
  }

  function loops({ channels, samplers }) {
    return channels.every(({ sampler, target }) => {
      const { output, interpolation } = samplers[sampler];
      const { bufferView, byteOffset = 0, componentType, count, type } = accessors[output];
      if (componentType !== FLOAT || interpolation === 'CUBICSPLINE') return true;
      const parts = COMPONENTS[type];
      const start = (bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
      const key = (i) => Array.from({ length: parts }, (_, c) => binary.readFloatLE(start + (i * parts + c) * 4));
      const [first, last] = [key(0), key(count - 1)];
      // A rotation and its negative are the same pose.
      const flip = target.path === 'rotation' && first.reduce((sum, value, c) => sum + value * last[c], 0) < 0 ? -1 : 1;
      return first.every((value, c) => Math.abs(value - flip * last[c]) < LOOP_TOLERANCE);
    });
  }

  return result(
    [
      `${width.toFixed(2)} x ${depth.toFixed(2)} m, ${height.toFixed(2)} m tall`,
      `${(levels.length ? levels : [triangles]).join(' > ')} triangles`,
      `${usedMaterials.size} materials`,
      images.length ? `${images.length} textures up to ${largest}` : 'no textures',
      clips.length ? `clips ${clips.join(', ')}` : 'no clips',
      `${megabytes.toFixed(2)} MB`,
    ].join(' · '),
  );
}

/** Names the shader module gives a special look, once that list exists. */
export function knownMaterialNames() {
  const list = path.join(REPO, 'src/contracts/material-names.json');
  return existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : undefined;
}

/** Every committed model, with the kind its visual.ts gives it. */
export function repoModels() {
  return globSync('src/modules/*/content/*/*.glb', { cwd: REPO }).sort().map((file) => {
    const visual = path.join(REPO, path.dirname(file), 'visual.ts');
    const kind = existsSync(visual) ? /\bkind: '(\w+)'/.exec(readFileSync(visual, 'utf8'))?.[1] : undefined;
    return { file: file.replaceAll('\\', '/'), kind };
  });
}

export function checkRepoModel({ file, kind }) {
  const report = checkModel(readFileSync(path.join(REPO, file)), kind, knownMaterialNames());
  const id = path.basename(path.dirname(file));
  if (path.basename(file) !== `${id}.glb`) report.errors.push(`It must be called ${id}.glb, like its folder.`);
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const reports =
    args[0] === '--kind'
      ? args.slice(2).map((file) => [file, checkModel(readFileSync(file), args[1], knownMaterialNames())])
      : repoModels().map((model) => [model.file, checkRepoModel(model)]);
  for (const [file, { errors, warnings, summary }] of reports) {
    console.log(`${path.basename(file)}: ${summary || 'unreadable'}`);
    for (const text of errors) console.log(`  FIX   ${text}`);
    for (const text of warnings) console.log(`  note  ${text}`);
  }
  if (reports.some(([, { errors }]) => errors.length)) process.exit(1);
}
