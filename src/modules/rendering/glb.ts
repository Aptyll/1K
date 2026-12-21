import type { MaterialLibrary } from '@contracts';
import { openGlb } from './gltf';
import type { GltfMaterial, GltfTextureInfo, OpenedGlb } from './gltf';
import { DEFAULT_MATERIAL, TEXTURE_SLOTS } from './material';
import type { Material, TextureSlot, TextureUse } from './material';
import { identity, multiply } from './matrix';
import type { Mat4 } from './matrix';
import { MeshBuilder, positionOf } from './mesh';
import type { Mesh, Model } from './mesh';
import { RigBuilder, localMatrix } from './skeleton/rig';

const TRIANGLES = 4;
/** An empty of this name says where another model's heart is. Its scale is the heart's radius in metres. */
const HEART_MARKER = 'heart-marker';
const BLENDING = { OPAQUE: 'opaque', MASK: 'cutout', BLEND: 'blended' } as const;
const WRAPPING: Record<number, GPUAddressMode> = { 33071: 'clamp-to-edge', 33648: 'mirror-repeat' };

type Looks = Pick<MaterialLibrary, 'indexOf' | 'isTransparent'>;
const STANDARD_ONLY: Looks = { indexOf: () => 0, isTransparent: () => false };

type UvTransform = NonNullable<NonNullable<GltfTextureInfo['extensions']>['KHR_texture_transform']>;

const textureInfos = (material: GltfMaterial | undefined): Partial<Record<TextureSlot, GltfTextureInfo>> => ({
  color: material?.pbrMetallicRoughness?.baseColorTexture,
  surface: material?.pbrMetallicRoughness?.metallicRoughnessTexture,
  normal: material?.normalTexture,
  emission: material?.emissiveTexture,
  occlusion: material?.occlusionTexture,
});

/** The one UV map and transform that all textures of a material use. */
function uvSource(material: GltfMaterial | undefined): { attribute: string; transform?: UvTransform } {
  const sources = Object.values(textureInfos(material)).flatMap((info) => {
    if (!info) return [];
    const { texCoord, offset = [0, 0], rotation = 0, scale = [1, 1] } = info.extensions?.KHR_texture_transform ?? {};
    return [{ attribute: `TEXCOORD_${texCoord ?? info.texCoord ?? 0}`, transform: { offset, rotation, scale } as UvTransform }];
  });
  const [first = { attribute: 'TEXCOORD_0' }, ...others] = sources;
  if (others.some((other) => JSON.stringify(other) !== JSON.stringify(first))) {
    throw new Error(`the textures of "${material?.name}" must all use the same UV map and mapping`);
  }
  return first;
}

function transformUvs(uvs: ArrayLike<number>, { offset = [0, 0], rotation = 0, scale = [1, 1] }: UvTransform): Float32Array {
  const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
  const out = new Float32Array(uvs.length);
  for (let i = 0; i < uvs.length; i += 2) {
    const [u, v] = [uvs[i]! * scale[0], uvs[i + 1]! * scale[1]];
    out[i] = cos * u + sin * v + offset[0];
    out[i + 1] = -sin * u + cos * v + offset[1];
  }
  return out;
}

function readMaterial(glb: OpenedGlb, source: GltfMaterial, looks: Looks): Material {
  const { gltf } = glb;
  const pbr = source.pbrMetallicRoughness ?? {};
  const [r = 1, g = 1, b = 1, a = 1] = pbr.baseColorFactor ?? [];
  const glow = source.emissiveFactor ?? [0, 0, 0];
  const strength = source.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
  const textures: Partial<Record<TextureSlot, TextureUse>> = {};
  const infos = textureInfos(source);
  for (const slot of TEXTURE_SLOTS) {
    const info = infos[slot];
    if (!info) continue;
    const texture = gltf.textures![info.index]!;
    const image = texture.extensions?.EXT_texture_webp?.source ?? texture.source;
    if (image === undefined) throw new Error(`"${source.name}" has a texture without an image`);
    const sampler = texture.sampler === undefined ? undefined : gltf.samplers![texture.sampler];
    textures[slot] = { image, wrapU: WRAPPING[sampler?.wrapS ?? 0] ?? 'repeat', wrapV: WRAPPING[sampler?.wrapT ?? 0] ?? 'repeat' };
  }
  const name = source.name ?? '';
  const look = looks.indexOf(name);
  return {
    name,
    look,
    color: [r, g, b, a],
    emission: [glow[0] * strength, glow[1] * strength, glow[2] * strength],
    metallic: pbr.metallicFactor ?? 1,
    roughness: pbr.roughnessFactor ?? 1,
    bumpiness: source.normalTexture?.scale ?? 1,
    occlusion: source.occlusionTexture?.strength ?? 1,
    cutoff: source.alphaCutoff ?? 0.5,
    blending: looks.isTransparent(look) ? 'blended' : BLENDING[source.alphaMode ?? 'OPAQUE'],
    doubleSided: source.doubleSided ?? false,
    textures,
  };
}

/**
 * Reads a .glb as one model, with its skeleton and clips if it has them.
 * See-through looks are blended, whatever the file says.
 */
export function modelFromGlb(data: ArrayBuffer, looks: Looks = STANDARD_ONLY): Model {
  const glb = openGlb(data);
  const { gltf, read } = glb;
  const materials = (gltf.materials ?? []).map((material) => readMaterial(glb, material, looks));
  // Surfaces without a material use this last one.
  materials.push(DEFAULT_MATERIAL);

  const builder = new MeshBuilder(materials);
  const rig = RigBuilder.for(glb);
  let marked: Mesh['heart'] | undefined;
  let levelLimits: number[] | undefined;
  /** `level` is set inside one version of the model, and `holder` is then the node whose movement it follows. */
  function visit(nodeIndex: number, parent: Mat4, level?: number, holder?: number): void {
    const node = gltf.nodes![nodeIndex]!;
    const simpler = level === undefined ? node.extensions?.MSFT_lod?.ids : undefined;
    if (simpler?.length) {
      const coverage = node.extras?.MSFT_screencoverage;
      if (!coverage || coverage.length < simpler.length) throw new Error(`"${node.name}" does not say when to use its simpler versions`);
      if (levelLimits) throw new Error('only one of its objects can have simpler versions. Join them first');
      levelLimits = coverage.slice(0, simpler.length);
      visit(nodeIndex, parent, 0);
      simpler.forEach((id, i) => visit(id, parent, i + 1, nodeIndex));
      return;
    }
    const world = multiply(parent, localMatrix(node));
    // Lets a separate part, such as a removable shield, be lit by a heart that another model draws.
    if (node.name === HEART_MARKER) {
      marked = [world[12]!, world[13]!, world[14]!, Math.hypot(world[0]!, world[1]!, world[2]!)];
    }
    for (const primitive of node.mesh === undefined ? [] : gltf.meshes![node.mesh]!.primitives) {
      if ((primitive.mode ?? TRIANGLES) !== TRIANGLES) continue;
      const { POSITION, NORMAL, COLOR_0 } = primitive.attributes;
      if (POSITION === undefined || NORMAL === undefined) throw new Error('export it with normals');
      const material = primitive.material ?? materials.length - 1;
      const { attribute, transform } = uvSource(gltf.materials?.[material]);
      const uvAccessor = primitive.attributes[attribute];
      if (uvAccessor === undefined && Object.keys(materials[material]!.textures).length) {
        throw new Error(`"${materials[material]!.name}" has textures, but a mesh that uses it has no UV map`);
      }
      const uvs = uvAccessor === undefined ? undefined : read(uvAccessor);
      const positions = read(POSITION);
      builder.add(
        {
          positions,
          normals: read(NORMAL),
          indices: primitive.indices === undefined ? Uint32Array.from({ length: positions.length / 3 }, (_, i) => i) : read(primitive.indices),
          uvs: uvs && transform ? transformUvs(uvs, transform) : uvs,
          colors: COLOR_0 === undefined ? undefined : read(COLOR_0),
          material,
        },
        // The bones place a skinned mesh. Its own node does not.
        node.skin === undefined ? world : identity(),
        level,
      );
      if (!rig) continue;
      if (node.skin === undefined) rig.addRigid(holder ?? nodeIndex, positions.length / 3);
      else {
        const { JOINTS_0, WEIGHTS_0 } = primitive.attributes;
        if (JOINTS_0 === undefined || WEIGHTS_0 === undefined) throw new Error('its skin has no weights');
        rig.addSkinned(node.skin, read(JOINTS_0), read(WEIGHTS_0));
      }
    }
    for (const child of node.children ?? []) visit(child, world, level, holder);
  }
  for (const root of gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? []) visit(root, identity());

  const built = builder.build();
  const mesh = built.heart[3] || !marked ? built : { ...built, heart: marked };
  if (!mesh.indices.length) throw new Error('it contains no triangles');
  const images = (gltf.images ?? []).map(({ bufferView, mimeType = 'image/png' }, i) => {
    if (bufferView === undefined) throw new Error(`image ${i} is not packed inside the .glb`);
    return { bytes: glb.bytes(bufferView), type: mimeType };
  });
  const skeleton = rig?.build(mesh.origins, (vertex) => positionOf(mesh, vertex));
  // Copies are culled by their radius, and a clip may reach further than the rest pose.
  return { mesh: skeleton ? { ...mesh, radius: Math.max(mesh.radius, skeleton.reach) } : mesh, materials, images, skeleton, levelLimits };
}
