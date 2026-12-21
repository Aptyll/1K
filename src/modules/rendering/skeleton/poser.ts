import type { ClipName, DrawItem } from '@contracts';
import { clipProgress } from './clips';
import poseShader from './pose.wgsl?raw';
import { BYTES_PER_INFLUENCE, FLOATS_PER_JOINT } from './rig';
import type { BakedClip, Rig } from './rig';

const BYTES_PER_MATRIX = FLOATS_PER_JOINT * 4;
/** `Job` in pose.wgsl: two moments of four numbers, the first output and the joint count. */
export const BYTES_PER_JOB = 40;

/** A rig whose poses are on the GPU. */
export interface LoadedRig {
  /** Where its frames start, counted in matrices. */
  firstMatrix: number;
  jointCount: number;
  clips: ReadonlyMap<ClipName, BakedClip>;
}

export type Pose = Pick<DrawItem, 'clip' | 'clipFrom'>;

/** Writes the two baked frames around a moment, how far between them it is, and its weight. */
function writeMoment(job: DataView, at: number, rig: LoadedRig, clip: Pose['clip'], weight: number): void {
  const baked = clip && rig.clips.get(clip.name);
  const place = baked ? clipProgress(clip.name, clip.seconds, baked.seconds) * baked.steps : 0;
  const step = baked ? Math.min(Math.floor(place), baked.steps - 1) : 0;
  // A clip the model does not have shows the rest pose, which is frame 0.
  const from = baked ? baked.firstFrame + step : 0;
  const to = baked ? from + 1 : 0;
  job.setUint32(at, rig.firstMatrix + from * rig.jointCount, true);
  job.setUint32(at + 4, rig.firstMatrix + to * rig.jointCount, true);
  job.setFloat32(at + 8, place - step, true);
  job.setFloat32(at + 12, weight, true);
}

/** Describes one copy's pose for pose.wgsl. */
export function writeJob(job: DataView, offset: number, rig: LoadedRig, { clip, clipFrom }: Pose, firstOutput: number): void {
  const leaving = clipFrom ? Math.min(Math.max(clipFrom.weight, 0), 1) : 0;
  writeMoment(job, offset, rig, clip, 1 - leaving);
  writeMoment(job, offset + 16, rig, clipFrom, leaving);
  job.setUint32(offset + 32, firstOutput, true);
  job.setUint32(offset + 36, rig.jointCount, true);
}

/** Poses every animated copy on the GPU, in one pass that all drawing passes share. */
export class Poser {
  /** For the vertex buffer of influences that goes beside a mesh's own vertices. */
  static readonly vertexLayout: GPUVertexBufferLayout = {
    arrayStride: BYTES_PER_INFLUENCE,
    attributes: [
      { shaderLocation: 8, offset: 0, format: 'uint8x4' },
      { shaderLocation: 9, offset: 4, format: 'unorm8x4' },
    ],
  };

  /** For the bind group that skin.wgsl reads. */
  readonly layout: GPUBindGroupLayout;
  private readonly device: GPUDevice;
  private readonly pipeline: GPUComputePipeline;
  private frames: GPUBuffer;
  private matrixCount = 0;
  private jobBytes = new DataView(new ArrayBuffer(BYTES_PER_JOB * 64));
  private jobs: GPUBuffer;
  private poses: GPUBuffer;
  private computeGroup: GPUBindGroup | undefined;
  private drawGroup: GPUBindGroup | undefined;
  private jobCount = 0;
  private poseCount = 0;

  static async create(device: GPUDevice): Promise<Poser> {
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: poseShader }) },
    });
    return new Poser(device, pipeline);
  }

  private constructor(device: GPUDevice, pipeline: GPUComputePipeline) {
    this.device = device;
    this.pipeline = pipeline;
    this.layout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }],
    });
    this.frames = this.storage(BYTES_PER_MATRIX);
    this.jobs = this.storage(this.jobBytes.byteLength);
    this.poses = this.storage(BYTES_PER_MATRIX);
  }

  addRig(rig: Rig): LoadedRig {
    const first = this.matrixCount;
    const count = first + rig.frameCount * rig.jointCount;
    if (count * BYTES_PER_MATRIX > this.frames.size) {
      const size = Math.max(count, first * 2) * BYTES_PER_MATRIX;
      const limit = this.device.limits.maxStorageBufferBindingSize;
      if (count * BYTES_PER_MATRIX > limit) throw new Error('all clips together need more memory than this device offers');
      const larger = this.storage(Math.min(size, Math.floor(limit / BYTES_PER_MATRIX) * BYTES_PER_MATRIX));
      if (first) {
        const encoder = this.device.createCommandEncoder();
        encoder.copyBufferToBuffer(this.frames, 0, larger, 0, first * BYTES_PER_MATRIX);
        this.device.queue.submit([encoder.finish()]);
      }
      this.frames.destroy();
      this.frames = larger;
      this.computeGroup = undefined;
    }
    this.device.queue.writeBuffer(this.frames, first * BYTES_PER_MATRIX, rig.matrices);
    this.matrixCount = count;
    return { firstMatrix: first, jointCount: rig.jointCount, clips: rig.clips };
  }

  /** Asks for one copy's pose this frame. Returns its first joint, for skin.wgsl. */
  add(rig: LoadedRig, pose: Pose): number {
    const offset = this.jobCount * BYTES_PER_JOB;
    if (offset >= this.jobBytes.byteLength) {
      const larger = new Uint8Array(this.jobBytes.byteLength * 2);
      larger.set(new Uint8Array(this.jobBytes.buffer));
      this.jobBytes = new DataView(larger.buffer);
    }
    const first = this.poseCount;
    writeJob(this.jobBytes, offset, rig, pose, first);
    this.jobCount++;
    this.poseCount += rig.jointCount;
    return first;
  }

  /** Records the work for every pose asked for since the last call. Call it before the first render pass. */
  encode(encoder: GPUCommandEncoder): void {
    if (this.jobs.size < this.jobBytes.byteLength) {
      this.jobs.destroy();
      this.jobs = this.storage(this.jobBytes.byteLength);
      this.computeGroup = undefined;
    }
    if (this.poses.size < this.poseCount * BYTES_PER_MATRIX) {
      this.poses.destroy();
      this.poses = this.storage(this.poseCount * 2 * BYTES_PER_MATRIX);
      this.computeGroup = undefined;
      this.drawGroup = undefined;
    }
    if (this.jobCount) {
      this.device.queue.writeBuffer(this.jobs, 0, this.jobBytes.buffer, 0, this.jobCount * BYTES_PER_JOB);
      this.computeGroup ??= this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [this.frames, this.jobs, this.poses].map((buffer, binding) => ({ binding, resource: { buffer } })),
      });
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, this.computeGroup);
      pass.dispatchWorkgroups(this.jobCount);
      pass.end();
    }
    this.jobCount = 0;
    this.poseCount = 0;
  }

  /** Valid after `encode`. */
  get bindGroup(): GPUBindGroup {
    return (this.drawGroup ??= this.device.createBindGroup({
      layout: this.layout,
      entries: [{ binding: 0, resource: { buffer: this.poses } }],
    }));
  }

  private storage(size: number): GPUBuffer {
    return this.device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
  }
}
