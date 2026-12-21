import type { CameraView, DrawItem, LightingState, Renderer, SettingsStore, ShapePart, VisualDef, VisualKind } from '@contracts';
import { meshFromGlb } from './glb';
import { itemMatrix, viewProjection } from './matrix';
import { FLOATS_PER_VERTEX, meshFromParts } from './mesh';
import type { Mesh } from './mesh';
import shaderSource from './shader.wgsl?raw';

const SAMPLES = 4;
const DEPTH_FORMAT: GPUTextureFormat = 'depth24plus';
/** A matrix and a tint. */
const FLOATS_PER_INSTANCE = 20;
const GLOBALS_FLOATS = 40;
const MISSING = 'missing';
const MISSING_PARTS: ShapePart[] = [{ shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0], color: '#ff00ff', glow: 1 }];

const STAND_IN = 'stand-in';
const STAND_IN_PARTS: ShapePart[] = [{ shape: 'sphere', size: [0.9, 1.6, 0.9], at: [0, 0.8, 0], color: '#8a93a0' }];

interface GpuMesh {
  vertices: GPUBuffer;
  indices: GPUBuffer;
  indexCount: number;
}

function encodeInstance(item: DrawItem): Float32Array {
  const data = new Float32Array(FLOATS_PER_INSTANCE);
  data.set(itemMatrix(item));
  data.set(item.tint ?? [1, 1, 1], 16);
  return data;
}

async function loadMesh(visual: VisualDef): Promise<Mesh> {
  if ('parts' in visual) return meshFromParts(visual.parts);
  const response = await fetch(visual.model);
  if (!response.ok) throw new Error(`${response.status} for ${visual.model}`);
  return meshFromGlb(await response.arrayBuffer());
}

/** Placeholder: one forward pass with a sun, sky light and fog. Copies of a visual are drawn together. */
export async function createRenderer(canvas: HTMLCanvasElement, { settings }: { settings: SettingsStore }): Promise<Renderer> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('This device or browser does not offer WebGPU. Try a current version of Chrome or Edge.');
  const device = await adapter.requestDevice();
  device.addEventListener('uncapturederror', (event) => console.error(event.error.message));

  const context = canvas.getContext('webgpu')!;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format });

  const module = device.createShaderModule({ code: shaderSource });
  const bindings = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const pipeline = await device.createRenderPipelineAsync({
    layout: device.createPipelineLayout({ bindGroupLayouts: [bindings] }),
    vertex: {
      module,
      buffers: [
        {
          arrayStride: FLOATS_PER_VERTEX * 4,
          attributes: [0, 1, 2, 3].map((i) => ({ shaderLocation: i, offset: i * 12, format: 'float32x3' as const })),
        },
      ],
    },
    fragment: { module, targets: [{ format }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
    multisample: { count: SAMPLES },
  });

  const globalsBuffer = device.createBuffer({ size: GLOBALS_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const meshes = new Map<string, GpuMesh>();
  const statics = new Set<{ visual: string; data: Float32Array }[]>();
  let drawn: { visual: string; data: Float32Array }[] = [];
  const reported = new Set<string>();
  const loading = new Map<string, VisualKind>();

  let instances = new Float32Array(0);
  let instanceBuffer: GPUBuffer | undefined;
  let bindGroup: GPUBindGroup | undefined;
  let targets: { color: GPUTexture; depth: GPUTexture } | undefined;

  function upload(id: string, mesh: Mesh): void {
    const create = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number) => {
      const buffer = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(buffer, 0, data);
      return buffer;
    };
    meshes.set(id, {
      vertices: create(mesh.vertices, GPUBufferUsage.VERTEX),
      indices: create(mesh.indices, GPUBufferUsage.INDEX),
      indexCount: mesh.indices.length,
    });
  }
  upload(MISSING, meshFromParts(MISSING_PARTS));
  upload(STAND_IN, meshFromParts(STAND_IN_PARTS));

  /** The mesh to draw for a visual, or null to leave it out while it loads. */
  function meshIdFor(visual: string): string | null {
    if (meshes.has(visual)) return visual;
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
    bindGroup = device.createBindGroup({
      layout: bindings,
      entries: [
        { binding: 0, resource: { buffer: globalsBuffer } },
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
    const create = (textureFormat: GPUTextureFormat) =>
      device.createTexture({ size: [width, height], sampleCount: SAMPLES, format: textureFormat, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    return (targets = { color: create(format), depth: create(DEPTH_FORMAT) });
  }

  function writeGlobals(view: CameraView, light: LightingState): void {
    const data = new Float32Array(GLOBALS_FLOATS);
    data.set(viewProjection(view, canvas.width / canvas.height));
    data.set(view.eye, 16);
    data.set(light.sunDirection, 20);
    data.set(light.sunColor, 24);
    data.set(light.skyColor, 28);
    data.set(light.groundColor, 32);
    data.set([...light.fogColor, light.fogDensity], 36);
    device.queue.writeBuffer(globalsBuffer, 0, data);
  }

  return {
    scene: {
      draw: (item) => void drawn.push({ visual: item.visual, data: encodeInstance(item) }),
      addStatic(items) {
        const group = items.map((item) => ({ visual: item.visual, data: encodeInstance(item) }));
        statics.add(group);
        return () => void statics.delete(group);
      },
    },

    async load(visuals) {
      for (const { id, kind } of visuals) loading.set(id, kind);
      await Promise.all(
        visuals.map(async (visual) => {
          try {
            upload(visual.id, await loadMesh(visual));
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
      const batches = new Map<string, Float32Array[]>();
      let count = 0;
      for (const group of [...statics, drawn]) {
        for (const { visual, data } of group) {
          const id = meshIdFor(visual);
          if (!id) continue;
          const batch = batches.get(id);
          if (batch) batch.push(data);
          else batches.set(id, [data]);
          count++;
        }
      }
      drawn = [];
      reserveInstances(count);
      let offset = 0;
      for (const batch of batches.values()) {
        for (const data of batch) {
          instances.set(data, offset);
          offset += FLOATS_PER_INSTANCE;
        }
      }
      device.queue.writeBuffer(instanceBuffer!, 0, instances, 0, offset);

      const { color, depth } = fitToCanvas();
      writeGlobals(view, light);
      const encoder = device.createCommandEncoder();
      const [r, g, b] = light.fogColor;
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: color.createView(),
            resolveTarget: context.getCurrentTexture().createView(),
            clearValue: { r, g, b, a: 1 },
            loadOp: 'clear',
            storeOp: 'discard',
          },
        ],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup!);
      let firstInstance = 0;
      for (const [id, batch] of batches) {
        const mesh = meshes.get(id)!;
        pass.setVertexBuffer(0, mesh.vertices);
        pass.setIndexBuffer(mesh.indices, 'uint32');
        pass.drawIndexed(mesh.indexCount, batch.length, 0, 0, firstInstance);
        firstInstance += batch.length;
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
