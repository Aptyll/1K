import type { ClipName, Vec3 } from '@contracts';
import type { GltfNode, OpenedGlb } from '../gltf';
import { fromTranslationRotationScale, identity, multiply } from '../matrix';
import type { Mat4 } from '../matrix';
import { CLIP_NAMES, isClipName, readClip, sampleTrack } from './clips';
import type { Clip, NodePose } from './clips';

/** Joint numbers are stored in a byte. */
const MAX_JOINTS = 256;
/** High enough that a sharp hit between two baked frames stays sharp. */
const FRAMES_PER_SECOND = 60;
/** A joint matrix is stored as its first three rows. */
export const FLOATS_PER_JOINT = 12;

export interface BakedClip {
  /** Frame numbers within the rig. The clip has `steps + 1` frames. */
  firstFrame: number;
  steps: number;
  seconds: number;
}

/** Every pose of a model, ready to blend. Frame 0 is the rest pose. */
export interface Rig {
  jointCount: number;
  frameCount: number;
  clips: ReadonlyMap<ClipName, BakedClip>;
  /** `frameCount * jointCount` matrices from the mesh to its posed place. */
  matrices: Float32Array<ArrayBuffer>;
}

/** Up to four joints per vertex: four joint bytes, then four weights that add up to 255. */
export const BYTES_PER_INFLUENCE = 8;

/** Everything that makes a mesh move. */
export interface Skeleton {
  rig: Rig;
  /** `BYTES_PER_INFLUENCE` for each vertex of the mesh. */
  influences: Uint8Array<ArrayBuffer>;
  /** The furthest any clip takes a vertex from the model's origin, in metres. */
  reach: number;
}

const NO_PARENT = -1;

export function localMatrix(node: GltfNode): Mat4 {
  if (node.matrix) return new Float32Array(node.matrix);
  const { translation, rotation, scale } = restPose(node);
  return fromTranslationRotationScale(translation, rotation, scale);
}

const restPose = (node: GltfNode): NodePose => ({
  translation: node.translation ?? [0, 0, 0],
  rotation: node.rotation ?? [0, 0, 0, 1],
  scale: node.scale ?? [1, 1, 1],
});

/** Inverts a matrix made of moves, turns and scales. */
export function invertAffine(m: Mat4): Mat4 | null {
  const [a, b, c, d, e, f, g, h, i] = [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!];
  const [x, y, z] = [e * i - f * h, c * h - b * i, b * f - c * e];
  const determinant = a * x + d * y + g * z;
  if (Math.abs(determinant) < 1e-12) return null;
  const k = 1 / determinant;
  const out = new Float32Array([
    x * k, y * k, z * k, 0,
    (f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k, 0,
    (d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k, 0,
    0, 0, 0, 1,
  ]);
  for (let row = 0; row < 3; row++) {
    out[12 + row] = -(out[row]! * m[12]! + out[4 + row]! * m[13]! + out[8 + row]! * m[14]!);
  }
  return out;
}

interface Joint {
  node: number;
  /** From the mesh to the joint's own space. */
  inverseBind: Mat4;
}

/**
 * Collects the joints that vertices really use, then bakes every clip.
 *
 * Skins and moving objects without a skin both become joints, so the GPU sees
 * only one kind of model. Control bones that no vertex follows cost nothing.
 * Vertices are added in the same order as to the mesh.
 */
export class RigBuilder {
  private readonly file: OpenedGlb;
  private readonly nodes: readonly GltfNode[];
  private readonly parents: number[];
  /** Parents come before their children. */
  private readonly order: number[] = [];
  private readonly moving = new Set<number>();
  private readonly clips = new Map<ClipName, Clip>();
  private readonly joints: Joint[] = [];
  private readonly jointIndex = new Map<string, number>();
  private readonly restGlobals: Mat4[];
  private readonly influences: Uint8Array[] = [];
  private readonly inverseBinds = new Map<number, Float32Array | Uint32Array>();

  /** Null for a model with nothing to animate. */
  static for(file: OpenedGlb): RigBuilder | null {
    return file.gltf.skins?.length || file.gltf.animations?.length ? new RigBuilder(file) : null;
  }

  private constructor(file: OpenedGlb) {
    this.file = file;
    this.nodes = file.gltf.nodes ?? [];
    this.parents = this.nodes.map(() => NO_PARENT);
    this.nodes.forEach((node, index) => node.children?.forEach((child) => (this.parents[child] = index)));
    this.parents.forEach((parent, index) => parent === NO_PARENT && this.order.push(index));
    for (const index of this.order) this.order.push(...(this.nodes[index]!.children ?? []));

    for (const animation of file.gltf.animations ?? []) {
      const name = animation.name ?? '';
      if (!isClipName(name)) {
        console.warn(`The clip "${name}" is not used. Clip names are ${CLIP_NAMES.join(', ')}.`);
        continue;
      }
      if (this.clips.has(name)) throw new Error(`it has two clips called "${name}"`);
      const clip = readClip(file, animation);
      this.clips.set(name, clip);
      for (const { node } of clip.tracks) this.moving.add(node);
    }
    for (const index of this.order) if (this.moving.has(this.parents[index]!)) this.moving.add(index);
    this.restGlobals = this.globals();
  }

  /** Adds vertices that hang from a node, without a skin. */
  addRigid(node: number, vertexCount: number): void {
    const inverseBind = this.moving.has(node) ? invertAffine(this.restGlobals[node]!) : null;
    if (this.moving.has(node) && !inverseBind) {
      throw new Error(`"${this.nodes[node]!.name}" has no size in its rest pose. Give it a size there and shrink it in the clip.`);
    }
    // Parts that never move share one joint that stays put.
    const joint = inverseBind ? this.joint({ node, inverseBind }) : this.joint({ node: NO_PARENT, inverseBind: identity() });
    const out = new Uint8Array(vertexCount * BYTES_PER_INFLUENCE);
    for (let i = 0; i < out.length; i += BYTES_PER_INFLUENCE) {
      out[i] = joint;
      out[i + 4] = 255;
    }
    this.influences.push(out);
  }

  /** Adds skinned vertices, from their JOINTS_0 and WEIGHTS_0 data. */
  addSkinned(skinIndex: number, joints: ArrayLike<number>, weights: ArrayLike<number>): void {
    const skin = this.file.gltf.skins![skinIndex]!;
    const out = new Uint8Array(joints.length * 2);
    for (let vertex = 0; vertex * 4 < joints.length; vertex++) {
      const slots = [0, 1, 2, 3].map((i) => vertex * 4 + i);
      const total = slots.reduce((sum, slot) => sum + weights[slot]!, 0);
      if (total <= 0) throw new Error('some vertices follow no bone. Weight every vertex to at least one');
      const bytes = slots.map((slot) => Math.round((weights[slot]! / total) * 255));
      // Rounding must not make a vertex shrink or grow, so the largest weight takes the difference.
      bytes[bytes.indexOf(Math.max(...bytes))]! += 255 - bytes.reduce((sum, value) => sum + value, 0);
      slots.forEach((slot, i) => {
        if (!bytes[i]) return;
        out[vertex * BYTES_PER_INFLUENCE + i] = this.skinJoint(skinIndex, skin, joints[slot]!);
        out[vertex * BYTES_PER_INFLUENCE + 4 + i] = bytes[i]!;
      });
    }
    this.influences.push(out);
  }

  /**
   * `origins` gives, for each vertex of the finished mesh, its place in the order they were added.
   * `positionOf` gives its resting place.
   */
  build(origins: Uint32Array, positionOf: (vertex: number) => Vec3): Skeleton {
    const added = new Uint8Array(this.influences.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of this.influences) {
      added.set(part, offset);
      offset += part.length;
    }
    // One 64-bit number is one vertex.
    const from = new BigUint64Array(added.buffer);
    const influences = new Uint8Array(origins.length * BYTES_PER_INFLUENCE);
    new BigUint64Array(influences.buffer).set(BigUint64Array.from(origins, (origin) => from[origin]!));
    const rig = this.bake();
    return { rig, influences, reach: reachOf(rig, influences, positionOf) };
  }

  private bake(): Rig {
    const frames: Mat4[][] = [this.restGlobals];
    const baked = new Map<ClipName, BakedClip>();
    for (const [name, clip] of this.clips) {
      const steps = Math.max(1, Math.round(clip.seconds * FRAMES_PER_SECOND));
      baked.set(name, { firstFrame: frames.length, steps, seconds: clip.seconds });
      for (let step = 0; step <= steps; step++) frames.push(this.globals(clip, clip.start + (step / steps) * clip.seconds));
    }

    const jointCount = this.joints.length;
    const matrices = new Float32Array(frames.length * jointCount * FLOATS_PER_JOINT);
    frames.forEach((globals, frame) => {
      this.joints.forEach(({ node, inverseBind }, joint) => {
        const matrix = node === NO_PARENT ? inverseBind : multiply(globals[node]!, inverseBind);
        const first = (frame * jointCount + joint) * FLOATS_PER_JOINT;
        for (let i = 0; i < FLOATS_PER_JOINT; i++) matrices[first + i] = matrix[(i % 4) * 4 + (i >> 2)]!;
      });
    });
    return { jointCount, frameCount: frames.length, clips: baked, matrices };
  }

  private skinJoint(skinIndex: number, skin: { joints: number[]; inverseBindMatrices?: number }, slot: number): number {
    const node = skin.joints[slot];
    if (node === undefined) throw new Error('its skin refers to a bone that does not exist');
    if (skin.inverseBindMatrices === undefined) return this.joint({ node, inverseBind: identity() }, `${skinIndex}/${slot}`);
    let all = this.inverseBinds.get(skinIndex);
    if (!all) this.inverseBinds.set(skinIndex, (all = this.file.read(skin.inverseBindMatrices)));
    return this.joint({ node, inverseBind: new Float32Array(all.slice(slot * 16, slot * 16 + 16)) }, `${skinIndex}/${slot}`);
  }

  private joint(joint: Joint, key = `node ${joint.node}`): number {
    const known = this.jointIndex.get(key);
    if (known !== undefined) return known;
    // Blender writes one skin per object, so the same bone can arrive several times.
    let index = this.joints.findIndex(
      ({ node, inverseBind }) => node === joint.node && inverseBind.every((value, i) => Math.abs(value - joint.inverseBind[i]!) < 1e-6),
    );
    if (index < 0) index = this.joints.push(joint) - 1;
    if (index >= MAX_JOINTS) throw new Error(`it has more than ${MAX_JOINTS} moving parts`);
    this.jointIndex.set(key, index);
    return index;
  }

  /** Every node's place in the model, in the rest pose or at a moment of a clip. */
  private globals(clip?: Clip, time = 0): Mat4[] {
    const poses = new Map<number, NodePose>();
    for (const track of clip?.tracks ?? []) {
      const pose = poses.get(track.node) ?? restPose(this.nodes[track.node]!);
      poses.set(track.node, { ...pose, [track.path]: sampleTrack(track, time) });
    }
    const out: Mat4[] = [];
    for (const index of this.order) {
      const pose = poses.get(index);
      const local = pose ? fromTranslationRotationScale(pose.translation, pose.rotation, pose.scale) : localMatrix(this.nodes[index]!);
      const parent = this.parents[index]!;
      out[index] = parent === NO_PARENT ? local : multiply(out[parent]!, local);
    }
    return out;
  }
}

/**
 * Follows the box around each joint's vertices through every frame. A blended
 * vertex lies between the places its joints take it to, so nothing reaches further.
 */
function reachOf({ jointCount, frameCount, matrices }: Rig, influences: Uint8Array, positionOf: (vertex: number) => Vec3): number {
  const low = Array.from({ length: jointCount }, () => [Infinity, Infinity, Infinity]);
  const high = Array.from({ length: jointCount }, () => [-Infinity, -Infinity, -Infinity]);
  for (let vertex = 0; vertex * BYTES_PER_INFLUENCE < influences.length; vertex++) {
    const position = positionOf(vertex);
    for (let slot = 0; slot < 4; slot++) {
      const at = vertex * BYTES_PER_INFLUENCE + slot;
      if (!influences[at + 4]) continue;
      const joint = influences[at]!;
      position.forEach((value, axis) => {
        low[joint]![axis] = Math.min(low[joint]![axis]!, value);
        high[joint]![axis] = Math.max(high[joint]![axis]!, value);
      });
    }
  }
  let reach = 0;
  for (let i = 0; i < frameCount * jointCount; i++) {
    const [from, to] = [low[i % jointCount]!, high[i % jointCount]!];
    for (let corner = 0; corner < 8; corner++) {
      const [x, y, z] = [0, 1, 2].map((axis) => (corner & (1 << axis) ? to[axis]! : from[axis]!)) as [number, number, number];
      const row = (r: number) => {
        const m = i * FLOATS_PER_JOINT + r * 4;
        return matrices[m]! * x + matrices[m + 1]! * y + matrices[m + 2]! * z + matrices[m + 3]!;
      };
      reach = Math.max(reach, Math.hypot(row(0), row(1), row(2)));
    }
  }
  return reach;
}
