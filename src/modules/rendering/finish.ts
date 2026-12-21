import finishSource from './finish.wgsl?raw';

export interface FinishPass {
  /** Converts the multisampled HDR picture into display colours on `output`. */
  run(encoder: GPUCommandEncoder, picture: GPUTextureView, output: GPUTextureView, exposure: number): void;
}

export async function createFinishPass(device: GPUDevice, format: GPUTextureFormat): Promise<FinishPass> {
  const module = device.createShaderModule({ code: finishSource });
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float', multisampled: true } },
    ],
  });
  const pipeline = await device.createRenderPipelineAsync({
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module },
    fragment: { module, targets: [{ format }] },
  });
  const settings = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  return {
    run(encoder, picture, output, exposure) {
      device.queue.writeBuffer(settings, 0, new Float32Array([exposure, 0, 0, 0]));
      const bindGroup = device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: settings } },
          { binding: 1, resource: picture },
        ],
      });
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: output, loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(3);
      pass.end();
    },
  };
}
