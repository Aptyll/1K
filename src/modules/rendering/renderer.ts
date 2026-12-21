import type { CameraView, DrawItem, LightingState, MaterialLibrary, Renderer, SettingsStore, ShapePart, Vec3, VisualKind } from '@contracts';
import { planesOf, touches } from './cull';
import { createFinishPass } from './finish';
import { levelFor } from './levels';
import { itemMatrix, viewProjection } from './matrix';
import type { Mat4 } from './matrix';
import { modelFromParts } from './mesh';
import { createModelLayout, createModelStore } from './models';
import type { GpuModel } from './models';
import { fitShadow } from './shadow-fit';
import { SHADOW_RESOLUTION, createShadowPass } from './shadows';
import { Poser } from './skeleton/poser';
import { createSpritePass } from './sprites';
import { DEPTH_FORMAT, PACKED_FEATURE, SAMPLES, createSurfacePipelines, pictureFormat } from './surface';

/** Matches `Instance` in frame.wgsl. */
const FLOATS_PER_INSTANCE = 20;
/** Where `firstJoint` is in an instance. */
const FIRST_JOINT = 19;
/** Matches `Frame` in frame.wgsl. */
const FRAME_FLOATS = 72;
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

/** Some copies of one part of a model. */
interface Draw {
  model: GpuModel;
  group: GpuModel['groups'][number];
  firstCopy: number;
  copies: number;
}

function draw(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline, { model, group, firstCopy, copies }: Draw): void {
  pass.setPipeline(pipeline);
  pass.setVertexBuffer(0, model.vertices);
  if (model.skeleton) pass.setVertexBuffer(1, model.skeleton.influences);
  pass.setIndexBuffer(model.indices, 'uint32');
  pass.setBindGroup(1, group.bindings);
  pass.drawIndexed(group.count, copies, group.first, 0, firstCopy);
}

const distanceSquared = (a: Vec3, b: Vec3): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Draws the shadow map, then the world in one lit pass into an HDR picture,
 * then converts it to display colours. Copies of a visual are drawn together.
 */
export async function createRenderer(canvas: HTMLCanvasElement, { materials, settings }: { materials: MaterialLibrary; settings: SettingsStore }): Promise<Renderer> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('This device or browser does not offer WebGPU. Try a current version of Chrome or Edge.');
  const device = await adapter.requestDevice({ requiredFeatures: adapter.features.has(PACKED_FEATURE) ? [PACKED_FEATURE] : [] });
  device.addEventListener('uncapturederror', (event) => console.error(event.error.message));
  let lost: string | undefined;
  void device.lost.then(({ message }) => (lost = message));

  const context = canvas.getContext('webgpu')!;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format });

  const frameEntries: GPUBindGroupLayoutEntry[] = [
    { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
  ];
  // The shadow pass cannot read the map that it is drawing.
  const casterLayout = device.createBindGroupLayout({ entries: frameEntries });
  const frameLayout = device.createBindGroupLayout({
    entries: [
      ...frameEntries,
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
    ],
  });
  const modelLayout = createModelLayout(device);
  const poser = await Poser.create(device);
  const pipelineFor = createSurfacePipelines(device, [frameLayout, modelLayout, poser.layout], materials.wgsl);
  const store = createModelStore(device, modelLayout, materials, pipelineFor, poser);
  const [shadows, finish] = await Promise.all([
    createShadowPass(device, [casterLayout, modelLayout, poser.layout]),
    createFinishPass(device, format),
  ]);

  const sprites = createSpritePass(device, { format: pictureFormat(device), depthFormat: DEPTH_FORMAT, samples: SAMPLES });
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
  let casterGroup: GPUBindGroup | undefined;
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
    const entries: GPUBindGroupEntry[] = [
      { binding: 0, resource: { buffer: frameBuffer } },
      { binding: 1, resource: { buffer: instanceBuffer } },
    ];
    casterGroup = device.createBindGroup({ layout: casterLayout, entries });
    frameGroup = device.createBindGroup({ layout: frameLayout, entries: [...entries, ...shadows.bindings] });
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
    return (targets = { color: create(pictureFormat(device), GPUTextureUsage.TEXTURE_BINDING), depth: create(DEPTH_FORMAT, 0) });
  }

  /** Uploads the camera and the light, and returns the two projections. */
  function writeFrame(view: CameraView, light: LightingState): { camera: Mat4; sun: Mat4 } {
    const data = new Float32Array(FRAME_FLOATS);
    const aspect = canvas.width / canvas.height;
    const shadow = fitShadow(view, aspect, light.sunDirection, SHADOW_RESOLUTION);
    const camera = viewProjection(view, aspect);
    data.set(camera);
    data.set([...view.eye, (performance.now() - startedAt) / 1000], 16);
    data.set([...light.sunDirection, shadow.texel], 20);
    data.set(light.sunColor, 24);
    data.set(light.skyColor, 28);
    data.set(light.groundColor, 32);
    data.set([...light.fogColor, light.fogDensity], 36);
    data.set(light.fill?.direction ?? [0, 1, 0], 40);
    data.set(light.fill?.color ?? [0, 0, 0], 44);
    data.set(light.rim?.direction ?? [0, 1, 0], 48);
    data.set(light.rim?.color ?? [0, 0, 0], 52);
    data.set(shadow.matrix, 56);
    device.queue.writeBuffer(frameBuffer, 0, data);
    return { camera, sun: shadow.matrix };
  }

  return {
    scene: {
      draw: (item) => void drawn.push(createCopy(item)),
      drawSprite: sprites.add,
      addStatic(items) {
        const group = items.map(createCopy);
        statics.add(group);
        return () => void statics.delete(group);
      },
      clipLength: (visual, clip) => models.get(visual)?.skeleton?.rig.clips.get(clip)?.seconds,
    },

    async load(visuals, after) {
      for (const { id, kind } of visuals) loading.set(id, kind);
      await after;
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
      // Otherwise the game would go on over a blank field. The app shows this to the player.
      if (lost !== undefined) throw new Error(`The graphics card stopped answering. Reload the page to go on.\n\n${lost}`);
      const { color, depth } = fitToCanvas();
      const { camera, sun } = writeFrame(view, light);
      const [seen, casting] = [planesOf(camera), planesOf(sun)];
      /** Copies of each visual, for each of its distance versions. */
      const batches = new Map<string, Copy[][]>();
      let count = 0;
      for (const group of [...statics, drawn]) {
        for (const copy of group) {
          const { visual, position, scale = 1 } = copy.item;
          const id = modelIdFor(visual);
          if (!id) continue;
          const model = models.get(id)!;
          const radius = model.radius * scale;
          // A copy outside the view still matters if its shadow may fall into it.
          if (!touches(seen, position, radius) && !touches(casting, position, radius)) continue;
          const level = levelFor(model.levelLimits, model.size * scale, Math.sqrt(distanceSquared(position, view.eye)), view.fovY);
          let levels = batches.get(id);
          if (!levels) batches.set(id, (levels = []));
          (levels[level] ??= []).push(copy);
          count++;
        }
      }
      drawn = [];
      reserveInstances(count);

      const solid: Draw[] = [];
      const seeThrough: (Draw & { distance: number })[] = [];
      let copyIndex = 0;
      const add = (model: GpuModel, level: number, batch: readonly Copy[]) => {
        for (const group of model.groups) {
          if ((group.level ?? level) !== level) continue;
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
      };
      for (const [id, levels] of batches) levels.forEach((batch, level) => add(models.get(id)!, level, batch));
      // See-through surfaces only look right on top of what is behind them.
      seeThrough.sort((a, b) => b.distance - a.distance);
      device.queue.writeBuffer(instanceBuffer!, 0, instances, 0, count * FLOATS_PER_INSTANCE);

      const encoder = device.createCommandEncoder();
      poser.encode(encoder);
      const shadowPass = shadows.begin(encoder);
      shadowPass.setBindGroup(0, casterGroup!);
      shadowPass.setBindGroup(2, poser.bindGroup);
      for (const item of solid) {
        const pipeline = shadows.pipelineFor(item.group.material, !!item.model.skeleton);
        if (pipeline && item.model.castsShadow) draw(shadowPass, pipeline, item);
      }
      shadowPass.end();

      const [r, g, b] = light.fogColor;
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: color.createView(), clearValue: { r, g, b, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
      pass.setBindGroup(0, frameGroup!);
      pass.setBindGroup(2, poser.bindGroup);
      for (const item of [...solid, ...seeThrough]) draw(pass, item.group.pipeline, item);
      sprites.draw(pass, view, canvas.width / canvas.height);
      pass.end();
      finish.run(encoder, color, context.getCurrentTexture().createView(), { exposure: light.exposure ?? 1, bloom: light.bloom ?? 0 });
      device.queue.submit([encoder.finish()]);
    },
  };
}
