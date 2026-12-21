import type { VisualDef } from '@contracts';
import { modelFromGlb } from './glb';
import { TEXTURE_SLOTS, encodeMaterials } from './material';
import type { Material } from './material';
import { modelFromParts } from './mesh';
import type { Model } from './mesh';
import type { LoadedRig, Poser } from './skeleton/poser';
import { createTextureLoader } from './textures';

/** A model on the graphics card. */
export interface GpuModel {
  vertices: GPUBuffer;
  indices: GPUBuffer;
  /** Only on models that can move. */
  skeleton?: { rig: LoadedRig; influences: GPUBuffer };
  /** One draw call each. */
  groups: readonly { first: number; count: number; material: Material; bindings: GPUBindGroup }[];
}

export interface ModelStore {
  readonly layout: GPUBindGroupLayout;
  fetch(visual: VisualDef): Promise<GpuModel>;
  upload(model: Model): Promise<GpuModel>;
}

async function readModel(visual: VisualDef): Promise<Model> {
  if ('parts' in visual) return modelFromParts(visual.parts);
  const response = await fetch(visual.model);
  if (!response.ok) throw new Error(`${response.status} for ${visual.model}`);
  return modelFromGlb(await response.arrayBuffer());
}

export function createModelStore(device: GPUDevice, poser: Poser): ModelStore {
  const textures = createTextureLoader(device);
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ...TEXTURE_SLOTS.map((_, i) => ({ binding: i + 2, visibility: GPUShaderStage.FRAGMENT, texture: {} })),
    ],
  });

  function createBuffer(data: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer {
    const buffer = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  }

  const store: ModelStore = {
    layout,
    fetch: async (visual) => store.upload(await readModel(visual)),
    async upload(model) {
      const { mesh, materials, skeleton } = model;
      const loaded = await textures.load(model);
      const table = createBuffer(encodeMaterials(materials), GPUBufferUsage.STORAGE);
      return {
        vertices: createBuffer(mesh.vertices, GPUBufferUsage.VERTEX),
        indices: createBuffer(mesh.indices, GPUBufferUsage.INDEX),
        skeleton: skeleton && {
          rig: poser.addRig(skeleton.rig),
          influences: createBuffer(skeleton.influences, GPUBufferUsage.VERTEX),
        },
        groups: mesh.groups.map(({ first, count, material }) => ({
          first,
          count,
          material: materials[material]!,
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
