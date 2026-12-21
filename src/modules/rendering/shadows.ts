import frameSource from './frame.wgsl?raw';
import type { Material } from './material';
import { VERTEX_LAYOUT } from './mesh';
import shadowSource from './shadow.wgsl?raw';
import { Poser } from './skeleton/poser';
import skinSource from './skeleton/skin.wgsl?raw';

/** Pixels along each side of the shadow map. */
export const SHADOW_RESOLUTION = 2048;
const SHADOW_FORMAT: GPUTextureFormat = 'depth32float';

export interface ShadowPass {
  /** Bindings 2 and 3 of the frame group. */
  readonly bindings: GPUBindGroupEntry[];
  begin(encoder: GPUCommandEncoder): GPURenderPassEncoder;
  /** The pipeline for a material on a still or a skinned model, or null if it throws no shadow. */
  pipelineFor(material: Material, skinned: boolean): GPURenderPipeline | null;
}

export async function createShadowPass(device: GPUDevice, layouts: GPUBindGroupLayout[]): Promise<ShadowPass> {
  const module = device.createShaderModule({ code: [frameSource, shadowSource, skinSource].join('\n') });
  const layout = device.createPipelineLayout({ bindGroupLayouts: layouts });
  const create = (cutout: boolean, skinned: boolean) =>
    device.createRenderPipelineAsync({
      label: `shadow${cutout ? ' cutout' : ''}${skinned ? ' skinned' : ''}`,
      layout,
      vertex: skinned
        ? { module, entryPoint: 'vertexSkinned', buffers: [VERTEX_LAYOUT, Poser.vertexLayout] }
        : { module, entryPoint: 'vertexMain', buffers: [VERTEX_LAYOUT] },
      ...(cutout && { fragment: { module, entryPoint: 'cutoutMain', targets: [] } }),
      // Both sides cast, so that open shells and leaves work.
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      depthStencil: { format: SHADOW_FORMAT, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2, depthBiasClamp: 0.01 },
    });
  const [solid, cutout, skinnedSolid, skinnedCutout] = await Promise.all([
    create(false, false),
    create(true, false),
    create(false, true),
    create(true, true),
  ]);

  const map = device.createTexture({
    size: [SHADOW_RESOLUTION, SHADOW_RESOLUTION],
    format: SHADOW_FORMAT,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const view = map.createView();
  const sampler = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });

  return {
    bindings: [
      { binding: 2, resource: view },
      { binding: 3, resource: sampler },
    ],
    begin: (encoder) =>
      encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: { view, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      }),
    pipelineFor({ blending }, skinned) {
      if (blending === 'blended') return null;
      if (blending === 'cutout') return skinned ? skinnedCutout : cutout;
      return skinned ? skinnedSolid : solid;
    },
  };
}
