import type { CameraView, Sprite, SpriteShape } from '@contracts';
import { normalize, viewProjection } from './matrix';
import shaderSource from './sprites.wgsl?raw';

/** Same order as the shape numbers in sprites.wgsl. */
const SHAPES: readonly SpriteShape[] = ['glow', 'disc', 'ring', 'arc', 'plate', 'band', 'frame', 'brackets', 'streak', 'spike', 'leaf'];
const FACING = { camera: 0, along: 1, fixed: 2 } as const;
export const FLOATS_PER_SPRITE = 28;
const VIEW_FLOATS = 20;
/** More than this in one frame are dropped, newest first. */
const MAX_SPRITES = 8192;

/** Writes one sprite in the layout of `Sprite` in sprites.wgsl. */
export function encodeSprite(sprite: Sprite, out: Float32Array, offset: number): void {
  const { shape, position, size, facing = 'camera', color, rim = color } = sprite;
  const { turn = 0, opacity = 1, glow = 0.5, line = 0.08, portion = 1, lift = 0 } = sprite;
  let mode: number = FACING.camera;
  let right: ArrayLike<number> = [1, 0, 0];
  let up: ArrayLike<number> = [0, 1, 0];
  if (facing === 'ground') {
    mode = FACING.fixed;
    up = [0, 0, -1];
  } else if (typeof facing === 'object') {
    if ('along' in facing) {
      mode = FACING.along;
      right = normalize(facing.along);
    } else {
      mode = FACING.fixed;
      ({ right, up } = facing);
    }
  }
  out.set(position, offset);
  out[offset + 3] = mode;
  out.set(right, offset + 4);
  out[offset + 7] = size[0] / 2;
  out.set(up, offset + 8);
  out[offset + 11] = size[1] / 2;
  out.set(color, offset + 12);
  out[offset + 15] = opacity;
  out.set(rim, offset + 16);
  out[offset + 19] = glow;
  out[offset + 20] = SHAPES.indexOf(shape);
  out[offset + 21] = line;
  out[offset + 22] = portion;
  out[offset + 23] = turn;
  out[offset + 24] = lift;
}

/** Draws every sprite of a frame in one call, over the solid world and in the order they were added. */
export function createSpritePass(
  device: GPUDevice,
  target: { format: GPUTextureFormat; depthFormat: GPUTextureFormat; samples: number },
) {
  const module = device.createShaderModule({ code: shaderSource });
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module },
    fragment: {
      module,
      targets: [
        {
          format: target.format,
          // Colour arrives already multiplied by its coverage, so paint and light share one draw.
          blend: {
            color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
            alpha: { srcFactor: 'zero', dstFactor: 'one' },
          },
        },
      ],
    },
    primitive: { topology: 'triangle-strip' },
    depthStencil: { format: target.depthFormat, depthWriteEnabled: false, depthCompare: 'less' },
    multisample: { count: target.samples },
  });
  const viewBuffer = device.createBuffer({ size: VIEW_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const data = new Float32Array(MAX_SPRITES * FLOATS_PER_SPRITE);
  const spriteBuffer = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: viewBuffer } },
      { binding: 1, resource: { buffer: spriteBuffer } },
    ],
  });
  let count = 0;

  return {
    add(sprite: Sprite): void {
      if (count < MAX_SPRITES) encodeSprite(sprite, data, count++ * FLOATS_PER_SPRITE);
    },
    draw(pass: GPURenderPassEncoder, view: CameraView, aspect: number): void {
      if (count === 0) return;
      const viewData = new Float32Array(VIEW_FLOATS);
      viewData.set(viewProjection(view, aspect));
      viewData.set(view.eye, 16);
      device.queue.writeBuffer(viewBuffer, 0, viewData);
      device.queue.writeBuffer(spriteBuffer, 0, data, 0, count * FLOATS_PER_SPRITE);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(4, count);
      count = 0;
    },
  };
}
