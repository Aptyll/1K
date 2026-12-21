import type { CameraView, DrawItem, LightingState, Renderer, SettingsStore, ShapePart, Vec3, VisualKind } from '@contracts';
import { createFinishPass } from './finish';
import { itemMatrix, viewProjection } from './matrix';
import { modelFromParts } from './mesh';
import { createModelStore } from './models';
import type { GpuModel } from './models';
import { Poser } from './skeleton/poser';
import { DEPTH_FORMAT, PICTURE_FORMAT, SAMPLES, createSurfacePipelines } from './surface';

/** Matches `Instance` in frame.wgsl. */
const FLOATS_PER_INSTANCE = 20;
/** Where `firstJoint` is in an instance. */
const FIRST_JOINT = 19;
/** Matches `Frame` in frame.wgsl. */
const FRAME_FLOATS = 56;
const MISSING = 'missing';
const MISSING_PARTS: ShapePart[] = [{ shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0], color: '#ff00ff', glow: 1 }];
const STAND_IN = 'stand-in';
const STAND_IN_PARTS: ShapePart[] = [{ shape: 'sphere', size: [0.9, 1.6, 0.9], at: [0, 0.8, 0], color: '#8a93a0' }];

interface Copy {
  item: DrawItem;
  data: Float32Array;
}

function createCopy(item: DrawItem): Copy {
  const data = new Float32Array(FLOATS_PER_INSTANCE);
  data.set(itemMatrix(item));
  data.set(item.tint ?? [1, 1, 1], 16);
  return { item, data };
}

const distanceSquared = (a: Vec3, b: Vec3): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Draws the world in one lit pass into an HDR picture, then converts it to
 * display colours. Copies of a visual are drawn together.
 */
export async function createRenderer(canvas: HTMLCanvasElement, { settings }: { settings: SettingsStore }): Promise<Renderer> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('This device or browser does not offer WebGPU. Try a current version of Chrome or Edge.');
  const device = await adapter.requestDevice();
  device.addEventListener('uncapturederror', (event) => console.error(event.error.message));

  const context = canvas.getContext('webgpu')!;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format });

  const frameLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const poser = await Poser.create(device);
  const store = createModelStore(device, poser);
  const [pipelineFor, finish] = await Promise.all([
    createSurfacePipelines(device, [frameLayout, store.layout, poser.layout]),
    createFinishPass(device, format),
  ]);

  const frameBuffer = device.createBuffer({ size: FRAME_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const models = new Map<string, GpuModel>([
    [MISSING, await store.upload(modelFromParts(MISSING_PARTS))],
    [STAND_IN, await store.upload(modelFromParts(STAND_IN_PARTS))],
  ]);
  const statics = new Set<Copy[]>();
  let drawn: Copy[] = [];
  const reported = new Set<string>();
  const loading = new Map<string, VisualKind>();
  const startedAt = performance.now();

  let instances = new Float32Array(0);
  let instanceBuffer: GPUBuffer | undefined;
  let frameGroup: GPUBindGroup | undefined;
  let targets: { color: GPUTexture; depth: GPUTexture } | undefined;

  /** The model to draw for a visual, or null to leave it out while it loads. */
  function modelIdFor(visual: string): string | null {
    if (models.has(visual)) return visual;
    const kind = loading.get(visual);
    if (kind) return kind === 'unit' || kind === 'building' ? STAND_IN : null;
    if (!reported.has(visual)) console.error(`No visual called "${visual}" is loaded`);
    reported.add(visual);
    return MISSING;
  }

  function reserveInstances(count: number): void {
    if (instanceBuffer && instances.length >= count * FLOATS_PER_INSTANCE) return;
    instances = new Float32Array(Math.max(256, count * 2) * FLOATS_PER_INSTANCE);
    instanceBuffer?.destroy();
    instanceBuffer = device.createBuffer({ size: instances.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    frameGroup = device.createBindGroup({
      layout: frameLayout,
      entries: [
        { binding: 0, resource: { buffer: frameBuffer } },
        { binding: 1, resource: { buffer: instanceBuffer } },
      ],
    });
  }

  function fitToCanvas(): NonNullable<typeof targets> {
    const limit = device.limits.maxTextureDimension2D;
    const density = devicePixelRatio * settings.current.graphics.resolution;
    const width = Math.min(limit, Math.max(1, Math.round(canvas.clientWidth * density)));
    const height = Math.min(limit, Math.max(1, Math.round(canvas.clientHeight * density)));
    if (targets?.color.width === width && targets.color.height === height) return targets;
    targets?.color.destroy();
    targets?.depth.destroy();
    canvas.width = width;
    canvas.height = height;
    const create = (textureFormat: GPUTextureFormat, usage: number) =>
      device.createTexture({ size: [width, height], sampleCount: SAMPLES, format: textureFormat, usage: usage | GPUTextureUsage.RENDER_ATTACHMENT });
    return (targets = { color: create(PICTURE_FORMAT, GPUTextureUsage.TEXTURE_BINDING), depth: create(DEPTH_FORMAT, 0) });
  }

  function writeFrame(view: CameraView, light: LightingState): void {
    const data = new Float32Array(FRAME_FLOATS);
    data.set(viewProjection(view, canvas.width / canvas.height));
    data.set([...view.eye, (performance.now() - startedAt) / 1000], 16);
    data.set(light.sunDirection, 20);
    data.set(light.sunColor, 24);
    data.set(light.skyColor, 28);
    data.set(light.groundColor, 32);
    data.set([...light.fogColor, light.fogDensity], 36);
    data.set(light.fill?.direction ?? [0, 1, 0], 40);
    data.set(light.fill?.color ?? [0, 0, 0], 44);
    data.set(light.rim?.direction ?? [0, 1, 0], 48);
    data.set(light.rim?.color ?? [0, 0, 0], 52);
    device.queue.writeBuffer(frameBuffer, 0, data);
  }

  return {
    scene: {
      draw: (item) => void drawn.push(createCopy(item)),
      addStatic(items) {
        const group = items.map(createCopy);
        statics.add(group);
        return () => void statics.delete(group);
      },
      clipLength: (visual, clip) => models.get(visual)?.skeleton?.rig.clips.get(clip)?.seconds,
    },

    async load(visuals) {
      for (const { id, kind } of visuals) loading.set(id, kind);
      await Promise.all(
        visuals.map(async (visual) => {
          try {
            models.set(visual.id, await store.fetch(visual));
          } catch (error) {
            reported.add(visual.id);
            console.error(`Could not load "${visual.id}":`, error);
          } finally {
            loading.delete(visual.id);
          }
        }),
      );
    },

    render(view, light) {
      const batches = new Map<string, Copy[]>();
      let count = 0;
      for (const group of [...statics, drawn]) {
        for (const copy of group) {
          const id = modelIdFor(copy.item.visual);
          if (!id) continue;
          const batch = batches.get(id);
          if (batch) batch.push(copy);
          else batches.set(id, [copy]);
          count++;
        }
      }
      drawn = [];
      reserveInstances(count);

      const solid: { model: GpuModel; group: GpuModel['groups'][number]; firstCopy: number; copies: number }[] = [];
      const seeThrough: ((typeof solid)[number] & { distance: number })[] = [];
      let copyIndex = 0;
      for (const [id, batch] of batches) {
        const model = models.get(id)!;
        for (const group of model.groups) {
          if (group.material.blending !== 'blended') solid.push({ model, group, firstCopy: copyIndex, copies: batch.length });
          else
            batch.forEach(({ item }, i) =>
              seeThrough.push({ model, group, firstCopy: copyIndex + i, copies: 1, distance: distanceSquared(item.position, view.eye) }),
            );
        }
        for (const { item, data } of batch) {
          if (model.skeleton) new Uint32Array(data.buffer)[FIRST_JOINT] = poser.add(model.skeleton.rig, item);
          instances.set(data, copyIndex++ * FLOATS_PER_INSTANCE);
        }
      }
      // See-through surfaces only look right on top of what is behind them.
      seeThrough.sort((a, b) => b.distance - a.distance);
      device.queue.writeBuffer(instanceBuffer!, 0, instances, 0, count * FLOATS_PER_INSTANCE);

      const { color, depth } = fitToCanvas();
      writeFrame(view, light);
      const encoder = device.createCommandEncoder();
      poser.encode(encoder);
      const [r, g, b] = light.fogColor;
      const picture = color.createView();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: picture, clearValue: { r, g, b, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
      pass.setBindGroup(0, frameGroup!);
      pass.setBindGroup(2, poser.bindGroup);
      for (const { model, group, firstCopy, copies } of [...solid, ...seeThrough]) {
        pass.setPipeline(pipelineFor(group.material, !!model.skeleton));
        pass.setVertexBuffer(0, model.vertices);
        if (model.skeleton) pass.setVertexBuffer(1, model.skeleton.influences);
        pass.setIndexBuffer(model.indices, 'uint32');
        pass.setBindGroup(1, group.bindings);
        pass.drawIndexed(group.count, copies, group.first, 0, firstCopy);
      }
      pass.end();
      finish.run(encoder, picture, context.getCurrentTexture().createView(), light.exposure ?? 1);
      device.queue.submit([encoder.finish()]);
    },
  };
}
