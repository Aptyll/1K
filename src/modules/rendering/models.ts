import type { MaterialLibrary, VisualDef } from '@contracts';
import { modelFromGlb } from './glb';
import { TEXTURE_SLOTS, encodeMaterials } from './material';
import type { Material } from './material';
import { modelFromParts } from './mesh';
import type { Model } from './mesh';
import { heartJointOf } from './skeleton/heart';
import type { LoadedRig, Poser } from './skeleton/poser';
import { createTextureLoader } from './textures';

/** A model on the graphics card. */
export interface GpuModel {
  vertices: GPUBuffer;
  indices: GPUBuffer;
  /** Around the model's origin, in metres. */
  radius: number;
  /** Diameter, in metres. */
  size: number;
  levelLimits: readonly number[];
  castsShadow: boolean;
  /** Only on models that can move. */
  skeleton?: { rig: LoadedRig; influences: GPUBuffer };
  /** One draw call each. */
  groups: readonly { first: number; count: number; level?: number; material: Material; pipeline: GPURenderPipeline; bindings: GPUBindGroup }[];
}

export interface ModelStore {
  fetch(visual: VisualDef): Promise<GpuModel>;
  upload(model: Model): Promise<GpuModel>;
}

async function readModel(visual: VisualDef, looks: MaterialLibrary): Promise<Model> {
  if ('parts' in visual) return modelFromParts(visual.parts);
  const response = await fetch(visual.model);
  if (!response.ok) throw new Error(`${response.status} for ${visual.model}`);
  return modelFromGlb(await response.arrayBuffer(), looks);
}

/** Bind group 1. */
export const createModelLayout = (device: GPUDevice): GPUBindGroupLayout =>
  device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ...TEXTURE_SLOTS.map((_, i) => ({ binding: i + 2, visibility: GPUShaderStage.FRAGMENT, texture: {} })),
    ],
  });

export function createModelStore(
  device: GPUDevice,
  layout: GPUBindGroupLayout,
  looks: MaterialLibrary,
  pipelineFor: (material: Material, skinned: boolean) => Promise<GPURenderPipeline>,
  poser: Poser,
): ModelStore {
  const textures = createTextureLoader(device);

  function createBuffer(data: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer {
    const buffer = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  }

  const store: ModelStore = {
    // Sparks and flashes give light, so they throw no shadow.
    fetch: async (visual) => ({ ...(await store.upload(await readModel(visual, looks))), castsShadow: visual.kind !== 'effect' }),
    async upload(model) {
      const { mesh, materials, skeleton } = model;
      const [loaded, pipelines] = await Promise.all([
        textures.load(model),
        Promise.all(mesh.groups.map(({ material }) => pipelineFor(materials[material]!, !!skeleton))),
      ]);
      const table = createBuffer(encodeMaterials(materials, mesh.heart, heartJointOf(model)), GPUBufferUsage.STORAGE);
      return {
        vertices: createBuffer(mesh.vertices, GPUBufferUsage.VERTEX),
        indices: createBuffer(mesh.indices, GPUBufferUsage.INDEX),
        radius: mesh.radius,
        size: mesh.size,
        levelLimits: model.levelLimits ?? [],
        castsShadow: true,
        skeleton: skeleton && {
          rig: poser.addRig(skeleton.rig),
          influences: createBuffer(skeleton.influences, GPUBufferUsage.VERTEX),
        },
        groups: mesh.groups.map(({ first, count, level, material }, i) => ({
          first,
          count,
          level,
          material: materials[material]!,
          pipeline: pipelines[i]!,
          bindings: device.createBindGroup({
            layout,
            entries: [{ binding: 0, resource: { buffer: table } }, ...loaded.bindingsFor(materials[material]!)],
          }),
        })),
      };
    },
  };
  return store;
}
