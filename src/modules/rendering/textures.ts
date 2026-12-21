import { TEXTURE_SLOTS } from './material';
import type { Material, TextureSlot } from './material';
import type { Model } from './mesh';
import mipsSource from './mips.wgsl?raw';

/** Colours are stored in sRGB, everything else as plain numbers. */
const FORMATS: Record<TextureSlot, GPUTextureFormat> = {
  color: 'rgba8unorm-srgb',
  surface: 'rgba8unorm',
  normal: 'rgba8unorm',
  emission: 'rgba8unorm-srgb',
  occlusion: 'rgba8unorm',
};
/** What a missing map holds. Factors multiply white, and a flat normal points straight out. */
const FLAT_NORMAL = [128, 128, 255, 255];
const WHITE = [255, 255, 255, 255];

export interface TextureLoader {
  /** Uploads the images a model uses, each once for each format. */
  load(model: Model): Promise<LoadedTextures>;
}

export interface LoadedTextures {
  /** Bindings 1 to 6 of the model group. */
  bindingsFor(material: Material): GPUBindGroupEntry[];
  destroy(): void;
}

export function createTextureLoader(device: GPUDevice): TextureLoader {
  const module = device.createShaderModule({ code: mipsSource });
  const pipelines = new Map<GPUTextureFormat, GPURenderPipeline>();
  const samplers = new Map<string, GPUSampler>();

  function pipelineFor(format: GPUTextureFormat): GPURenderPipeline {
    let pipeline = pipelines.get(format);
    if (!pipeline) {
      pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } });
      pipelines.set(format, pipeline);
    }
    return pipeline;
  }

  function solid(texel: number[]): GPUTextureView {
    const texture = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture }, new Uint8Array(texel), { bytesPerRow: 4 }, [1, 1]);
    return texture.createView();
  }
  const white = solid(WHITE);
  const flat = solid(FLAT_NORMAL);

  function fillMips(texture: GPUTexture): void {
    const pipeline = pipelineFor(texture.format);
    const encoder = device.createCommandEncoder();
    for (let level = 1; level < texture.mipLevelCount; level++) {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }],
      });
      pass.setPipeline(pipeline);
      const larger = texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 });
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: larger }] }));
      pass.draw(3);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  }

  function copyImage(source: ImageBitmap, texture: GPUTexture): void {
    const size = [source.width, source.height] as const;
    try {
      device.queue.copyExternalImageToTexture({ source }, { texture }, size);
    } catch {
      // Some browsers without a graphics card cannot do that, but can still read the pixels back.
      const canvas = new OffscreenCanvas(...size).getContext('2d', { willReadFrequently: true })!;
      canvas.drawImage(source, 0, 0);
      const { data } = canvas.getImageData(0, 0, ...size);
      device.queue.writeTexture({ texture }, data, { bytesPerRow: source.width * 4 }, size);
    }
  }

  function samplerFor({ textures }: Material): GPUSampler {
    const { wrapU = 'repeat', wrapV = 'repeat' } = Object.values(textures)[0] ?? {};
    const key = `${wrapU} ${wrapV}`;
    let sampler = samplers.get(key);
    if (!sampler) {
      sampler = device.createSampler({
        addressModeU: wrapU,
        addressModeV: wrapV,
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'linear',
        // Keeps the road sharp where the camera sees it at a slant.
        maxAnisotropy: 8,
      });
      samplers.set(key, sampler);
    }
    return sampler;
  }

  return {
    async load({ images, materials }) {
      const wanted = new Map<string, { image: number; format: GPUTextureFormat }>();
      for (const { textures } of materials) {
        for (const slot of TEXTURE_SLOTS) {
          const use = textures[slot];
          if (use) wanted.set(`${use.image} ${FORMATS[slot]}`, { image: use.image, format: FORMATS[slot] });
        }
      }
      const bitmaps = new Map(
        await Promise.all(
          [...new Set([...wanted.values()].map(({ image }) => image))].map(async (image) => {
            const { bytes, type } = images[image]!;
            // Without these options the browser may change the numbers in normal and roughness maps.
            const options: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
            return [image, await createImageBitmap(new Blob([bytes], { type }), options)] as const;
          }),
        ),
      );

      const uploaded = new Map<string, GPUTexture>();
      for (const [key, { image, format }] of wanted) {
        const source = bitmaps.get(image)!;
        const texture = device.createTexture({
          size: [source.width, source.height],
          format,
          mipLevelCount: Math.floor(Math.log2(Math.max(source.width, source.height))) + 1,
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
        });
        copyImage(source, texture);
        fillMips(texture);
        uploaded.set(key, texture);
      }
      for (const bitmap of bitmaps.values()) bitmap.close();

      return {
        bindingsFor(material) {
          const views = TEXTURE_SLOTS.map((slot) => {
            const use = material.textures[slot];
            return use ? uploaded.get(`${use.image} ${FORMATS[slot]}`)!.createView() : slot === 'normal' ? flat : white;
          });
          return [samplerFor(material), ...views].map((resource, i) => ({ binding: i + 1, resource }));
        },
        destroy() {
          for (const texture of uploaded.values()) texture.destroy();
        },
      };
    },
  };
}
