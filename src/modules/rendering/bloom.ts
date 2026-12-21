import bloomSource from './bloom.wgsl?raw';

/** Each step doubles the width of the glow. */
const STEPS = 6;
const FORMAT: GPUTextureFormat = 'rgba16float';

export interface Bloom {
  /** Draws the glow of the picture at half its size, and returns it. */
  run(encoder: GPUCommandEncoder, picture: GPUTexture, exposure: number): GPUTextureView;
}

/** Everything is made on first use, because the game view has no bloom. */
export function createBloom(device: GPUDevice): Bloom {
  let ready: ReturnType<typeof prepare> | undefined;
  let chain: { of: GPUTexture; views: GPUTextureView[]; texture: GPUTexture } | undefined;

  function prepare() {
    const module = device.createShaderModule({ code: bloomSource });
    const create = (entryPoint: string, blend?: GPUBlendState) =>
      device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, entryPoint, targets: [{ format: FORMAT, blend }] } });
    const add: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
    return {
      bright: create('brightMain'),
      shrink: create('shrinkMain'),
      grow: create('growMain', { color: add, alpha: add }),
      sampler: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }),
      exposure: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
    };
  }

  function chainFor(picture: GPUTexture): GPUTextureView[] {
    if (chain?.of === picture) return chain.views;
    chain?.texture.destroy();
    const [width, height] = [Math.max(1, picture.width >> 1), Math.max(1, picture.height >> 1)];
    const mipLevelCount = Math.min(STEPS, Math.floor(Math.log2(Math.max(width, height))) + 1);
    const texture = device.createTexture({
      size: [width, height],
      mipLevelCount,
      format: FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const views = Array.from({ length: mipLevelCount }, (_, i) => texture.createView({ baseMipLevel: i, mipLevelCount: 1 }));
    chain = { of: picture, views, texture };
    return views;
  }

  return {
    run(encoder, picture, exposure) {
      const { bright, shrink, grow, sampler, exposure: exposureBuffer } = (ready ??= prepare());
      const views = chainFor(picture);
      device.queue.writeBuffer(exposureBuffer, 0, new Float32Array([exposure]));

      const step = (pipeline: GPURenderPipeline, target: GPUTextureView, entries: GPUBindGroupEntry[], loadOp: GPULoadOp) => {
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: target, loadOp, storeOp: 'store' }] });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
        pass.draw(3);
        pass.end();
      };
      const from = (view: GPUTextureView): GPUBindGroupEntry[] => [
        { binding: 0, resource: sampler },
        { binding: 1, resource: view },
      ];
      step(bright, views[0]!, [{ binding: 2, resource: picture.createView() }, { binding: 3, resource: { buffer: exposureBuffer } }], 'clear');
      for (let i = 1; i < views.length; i++) step(shrink, views[i]!, from(views[i - 1]!), 'clear');
      for (let i = views.length - 1; i > 0; i--) step(grow, views[i - 1]!, from(views[i]!), 'load');
      return views[0]!;
    },
  };
}
