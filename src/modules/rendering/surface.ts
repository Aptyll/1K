import frameSource from './frame.wgsl?raw';
import lightingSource from './lighting.wgsl?raw';
import { TEXTURE_SLOTS } from './material';
import type { Material, TextureSlot } from './material';
import { VERTEX_LAYOUT } from './mesh';
import shadowSource from './receive-shadow.wgsl?raw';
import { Poser } from './skeleton/poser';
import skinSource from './skeleton/skin.wgsl?raw';
import surfaceSource from './surface.wgsl?raw';

/** Ask for this when creating the device, where it is offered. It halves the memory traffic of the picture. */
export const PACKED_FEATURE: GPUFeatureName = 'rg11b10ufloat-renderable';
export const DEPTH_FORMAT: GPUTextureFormat = 'depth24plus';
export const SAMPLES = 4;

/** What the main pass draws into. Tone mapping comes later, so colours are linear and may go above 1. It may have no alpha. */
export const pictureFormat = (device: GPUDevice): GPUTextureFormat =>
  device.features.has(PACKED_FEATURE) ? 'rg11b10ufloat' : 'rgba16float';

const PREMULTIPLIED: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
const ENTRY_POINTS = { opaque: 'opaqueMain', cutout: 'cutoutMain', blended: 'blendedMain' } as const;
const MAP_SWITCHES: Record<TextureSlot, string> = {
  color: 'COLOR_MAP',
  surface: 'SURFACE_MAP',
  normal: 'NORMAL_MAP',
  emission: 'EMISSION_MAP',
  occlusion: 'OCCLUSION_MAP',
};

/** Makes the pipeline for a material on a still or a skinned model. Materials with the same look, kinds of maps and blending share one. */
export function createSurfacePipelines(
  device: GPUDevice,
  layouts: GPUBindGroupLayout[],
  /** Defines `shadeMaterial`. See MaterialLibrary. */
  looks: string,
): (material: Material, skinned: boolean) => Promise<GPURenderPipeline> {
  const module = device.createShaderModule({ code: [frameSource, shadowSource, lightingSource, looks, surfaceSource, skinSource].join('\n') });
  const layout = device.createPipelineLayout({ bindGroupLayouts: layouts });
  const format = pictureFormat(device);
  const pipelines = new Map<string, Promise<GPURenderPipeline>>();

  return ({ look, blending, doubleSided, textures }, skinned) => {
    const maps = TEXTURE_SLOTS.filter((slot) => textures[slot]);
    const label = [`look ${look}`, blending, ...(doubleSided ? ['double-sided'] : []), ...(skinned ? ['skinned'] : []), ...maps].join(' ');
    let pipeline = pipelines.get(label);
    if (!pipeline) {
      pipeline = device.createRenderPipelineAsync({
        label,
        layout,
        vertex: skinned
          ? { module, entryPoint: 'vertexSkinned', buffers: [VERTEX_LAYOUT, Poser.vertexLayout] }
          : { module, entryPoint: 'vertexMain', buffers: [VERTEX_LAYOUT] },
        fragment: {
          module,
          entryPoint: ENTRY_POINTS[blending],
          constants: { LOOK: look, PACKED: Number(format === 'rg11b10ufloat'), ...Object.fromEntries(maps.map((slot) => [MAP_SWITCHES[slot], 1])) },
          targets: [{ format, ...(blending === 'blended' && { blend: { color: PREMULTIPLIED, alpha: PREMULTIPLIED } }) }],
        },
        primitive: { topology: 'triangle-list', cullMode: doubleSided ? 'none' : 'back' },
        depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: blending !== 'blended', depthCompare: 'less' },
        multisample: { count: SAMPLES },
      });
      pipelines.set(label, pipeline);
    }
    return pipeline;
  };
}
