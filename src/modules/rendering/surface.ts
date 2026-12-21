import frameSource from './frame.wgsl?raw';
import lightingSource from './lighting.wgsl?raw';
import type { Blending, Material } from './material';
import { VERTEX_LAYOUT } from './mesh';
import standardLook from './standard-look.wgsl?raw';
import surfaceSource from './surface.wgsl?raw';

/** What the main pass draws into. Tone mapping comes later, so colours are linear and may go above 1. */
export const PICTURE_FORMAT: GPUTextureFormat = 'rgba16float';
export const DEPTH_FORMAT: GPUTextureFormat = 'depth24plus';
export const SAMPLES = 4;

const PREMULTIPLIED: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };

/** Prepares every pipeline the main pass needs, and picks the one for a material. */
export async function createSurfacePipelines(
  device: GPUDevice,
  layouts: GPUBindGroupLayout[],
): Promise<(material: Material) => GPURenderPipeline> {
  const module = device.createShaderModule({ code: [frameSource, lightingSource, standardLook, surfaceSource].join('\n') });
  const layout = device.createPipelineLayout({ bindGroupLayouts: layouts });

  const create = (blending: Blending, doubleSided: boolean) =>
    device.createRenderPipelineAsync({
      label: `${blending}${doubleSided ? ' double-sided' : ''}`,
      layout,
      vertex: { module, entryPoint: 'vertexMain', buffers: [VERTEX_LAYOUT] },
      fragment: {
        module,
        entryPoint: 'fragmentMain',
        constants: { CUTOUT: Number(blending === 'cutout'), BLENDED: Number(blending === 'blended') },
        targets: [{ format: PICTURE_FORMAT, ...(blending === 'blended' && { blend: { color: PREMULTIPLIED, alpha: PREMULTIPLIED } }) }],
      },
      primitive: { topology: 'triangle-list', cullMode: doubleSided ? 'none' : 'back' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: blending !== 'blended', depthCompare: 'less' },
      multisample: { count: SAMPLES, alphaToCoverageEnabled: blending === 'cutout' },
    });

  const keyOf = (blending: Blending, doubleSided: boolean) => `${blending} ${doubleSided}`;
  const pipelines = new Map(
    await Promise.all(
      (['opaque', 'cutout', 'blended'] as const).flatMap((blending) =>
        [false, true].map(async (doubleSided) => [keyOf(blending, doubleSided), await create(blending, doubleSided)] as const),
      ),
    ),
  );
  return ({ blending, doubleSided }) => pipelines.get(keyOf(blending, doubleSided))!;
}
