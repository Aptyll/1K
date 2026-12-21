import frameSource from './frame.wgsl?raw';
import lightingSource from './lighting.wgsl?raw';
import type { Blending, Material } from './material';
import { VERTEX_LAYOUT } from './mesh';
import { Poser } from './skeleton/poser';
import skinSource from './skeleton/skin.wgsl?raw';
import standardLook from './standard-look.wgsl?raw';
import surfaceSource from './surface.wgsl?raw';

/** What the main pass draws into. Tone mapping comes later, so colours are linear and may go above 1. */
export const PICTURE_FORMAT: GPUTextureFormat = 'rgba16float';
export const DEPTH_FORMAT: GPUTextureFormat = 'depth24plus';
export const SAMPLES = 4;

const PREMULTIPLIED: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };

/** Prepares every pipeline the main pass needs, and picks the one for a material on a still or a skinned model. */
export async function createSurfacePipelines(
  device: GPUDevice,
  layouts: GPUBindGroupLayout[],
): Promise<(material: Material, skinned: boolean) => GPURenderPipeline> {
  const module = device.createShaderModule({ code: [frameSource, lightingSource, standardLook, surfaceSource, skinSource].join('\n') });
  const layout = device.createPipelineLayout({ bindGroupLayouts: layouts });

  const create = (blending: Blending, doubleSided: boolean, skinned: boolean) =>
    device.createRenderPipelineAsync({
      label: `${blending}${doubleSided ? ' double-sided' : ''}${skinned ? ' skinned' : ''}`,
      layout,
      vertex: skinned
        ? { module, entryPoint: 'vertexSkinned', buffers: [VERTEX_LAYOUT, Poser.vertexLayout] }
        : { module, entryPoint: 'vertexMain', buffers: [VERTEX_LAYOUT] },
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

  const keyOf = (blending: Blending, doubleSided: boolean, skinned: boolean) => `${blending} ${doubleSided} ${skinned}`;
  const pipelines = new Map(
    await Promise.all(
      (['opaque', 'cutout', 'blended'] as const).flatMap((blending) =>
        [false, true].flatMap((doubleSided) =>
          [false, true].map(
            async (skinned) => [keyOf(blending, doubleSided, skinned), await create(blending, doubleSided, skinned)] as const,
          ),
        ),
      ),
    ),
  );
  return ({ blending, doubleSided }, skinned) => pipelines.get(keyOf(blending, doubleSided, skinned))!;
}
