import type { ClipName, Vec3 } from '@contracts';
import type { GltfAnimation, OpenedGlb } from '../gltf';

/** Where a node sits relative to its parent. */
export interface NodePose {
  translation: Vec3;
  rotation: readonly number[];
  scale: Vec3;
}

type Path = keyof NodePose;

interface Track {
  node: number;
  path: Path;
  times: ArrayLike<number>;
  values: ArrayLike<number>;
  interpolation: 'LINEAR' | 'STEP' | 'CUBICSPLINE';
}

export interface Clip {
  /** Time of the first key. Blender often starts at frame 1, not 0. */
  start: number;
  seconds: number;
  tracks: Track[];
}

/** Clips that repeat. The others play once and hold their last pose. */
const LOOPS: Record<ClipName, boolean> = { idle: true, move: true, attack: false, hit: false, death: false, spawn: false };

export const isClipName = (name: string): name is ClipName => Object.hasOwn(LOOPS, name);
export const CLIP_NAMES = Object.keys(LOOPS) as ClipName[];

const isPath = (path: string): path is Path => path === 'translation' || path === 'rotation' || path === 'scale';

export function readClip({ read }: OpenedGlb, animation: GltfAnimation): Clip {
  const tracks: Track[] = [];
  let start = Infinity;
  let end = -Infinity;
  for (const { sampler, target } of animation.channels) {
    if (target.node === undefined || !isPath(target.path)) continue;
    const { input, output, interpolation = 'LINEAR' } = animation.samplers[sampler]!;
    const times = read(input);
    if (!times.length) continue;
    start = Math.min(start, times[0]!);
    end = Math.max(end, times[times.length - 1]!);
    tracks.push({ node: target.node, path: target.path, times, values: read(output), interpolation });
  }
  if (!tracks.length) return { start: 0, seconds: 0, tracks };
  return { start, seconds: end - start, tracks };
}

/** Position within a clip, from 0 at its start to 1 at its end. */
export function clipProgress(name: ClipName, seconds: number, length: number): number {
  if (length <= 0) return 0;
  const progress = seconds / length;
  return LOOPS[name] ? progress - Math.floor(progress) : Math.min(Math.max(progress, 0), 1);
}

function slerp(a: readonly number[], b: readonly number[], t: number): number[] {
  let cosine = a.reduce((sum, value, i) => sum + value * b[i]!, 0);
  // q and -q are the same rotation, so take the shorter way round.
  const sign = cosine < 0 ? -1 : 1;
  cosine *= sign;
  let [from, to] = [1 - t, t];
  if (cosine < 0.9995) {
    const angle = Math.acos(cosine);
    from = Math.sin(from * angle) / Math.sin(angle);
    to = Math.sin(to * angle) / Math.sin(angle);
  }
  return unit(a.map((value, i) => value * from + b[i]! * sign * to));
}

function unit(q: number[]): number[] {
  const length = Math.hypot(...q) || 1;
  return q.map((value) => value / length);
}

export function sampleTrack({ path, times, values, interpolation }: Track, time: number): number[] {
  const width = path === 'rotation' ? 4 : 3;
  const cubic = interpolation === 'CUBICSPLINE';
  // Cubic keys store an incoming tangent, the value and an outgoing tangent.
  const read = (key: number, part = 1): number[] => {
    const first = cubic ? (key * 3 + part) * width : key * width;
    return Array.from({ length: width }, (_, i) => values[first + i]!);
  };

  let low = 0;
  let high = times.length - 1;
  if (time <= times[low]!) return read(low);
  if (time >= times[high]!) return read(high);
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (times[middle]! <= time) low = middle;
    else high = middle;
  }
  if (interpolation === 'STEP') return read(low);

  const span = times[high]! - times[low]!;
  const t = (time - times[low]!) / span;
  const [a, b] = [read(low), read(high)];
  if (!cubic) return path === 'rotation' ? slerp(a, b, t) : a.map((value, i) => value + (b[i]! - value) * t);

  const [leaving, arriving] = [read(low, 2), read(high, 0)];
  const [t2, t3] = [t * t, t * t * t];
  const value = a.map(
    (from, i) =>
      (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * span * leaving[i]! + (3 * t2 - 2 * t3) * b[i]! + (t3 - t2) * span * arriving[i]!,
  );
  return path === 'rotation' ? unit(value) : value;
}
