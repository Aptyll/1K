/** Measuring pictures. Nothing here knows about the game, so it can be tested on its own. */

/** RGBA, 8 bits per channel, like the browser's ImageData. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
/** 1 where the thing of interest is visible. */
export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}
export type Lab = readonly [l: number, a: number, b: number];

type Matrix = readonly [readonly number[], readonly number[], readonly number[]];
/** Machado, Oliveira and Fernandes 2009, full severity, applied to linear light. */
export const COLOR_BLINDNESS = {
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
} as const satisfies Record<string, Matrix>;
export type Vision = 'normal' | 'grayscale' | keyof typeof COLOR_BLINDNESS;
export const VISIONS: readonly Vision[] = ['normal', 'grayscale', 'deuteranopia', 'protanopia', 'tritanopia'];

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toSrgb = (c: number): number => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp01 = (c: number): number => Math.min(1, Math.max(0, c));

/** Linear light as a person with this vision would see it. */
export function seenAs(vision: Vision, r: number, g: number, b: number): [number, number, number] {
  if (vision === 'normal') return [r, g, b];
  if (vision === 'grayscale') {
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return [y, y, y];
  }
  const m = COLOR_BLINDNESS[vision];
  const row = (i: 0 | 1 | 2) => clamp01(m[i][0] * r + m[i][1] * g + m[i][2] * b);
  return [row(0), row(1), row(2)];
}

/** CIE Lab (D65) of linear light. A difference of about 2 is just visible side by side. */
export function labOf(r: number, g: number, b: number): Lab {
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const difference = (p: Lab, q: Lab): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

export function withVision(picture: Picture, vision: Vision): Picture {
  const data = new Uint8ClampedArray(picture.data);
  for (let i = 0; i < data.length; i += 4) {
    const seen = seenAs(vision, LINEAR[data[i]!]!, LINEAR[data[i + 1]!]!, LINEAR[data[i + 2]!]!);
    for (let c = 0; c < 3; c++) data[i + c] = toSrgb(seen[c]!);
  }
  return { width: picture.width, height: picture.height, data };
}

/** The average color of an area, which is what is left of it at a glance. */
export function averageLab(picture: Picture, pixels: Iterable<number>, vision: Vision = 'normal'): Lab | null {
  const sum = [0, 0, 0];
  let count = 0;
  for (const i of pixels) {
    count++;
    for (let c = 0; c < 3; c++) sum[c]! += LINEAR[picture.data[i * 4 + c]!]!;
  }
  if (!count) return null;
  return labOf(...seenAs(vision, sum[0]! / count, sum[1]! / count, sum[2]! / count));
}

export function labAt({ data }: Picture, pixel: number): Lab {
  return labOf(LINEAR[data[pixel * 4]!]!, LINEAR[data[pixel * 4 + 1]!]!, LINEAR[data[pixel * 4 + 2]!]!);
}

/** The pixels a mask covers. */
export function* covered(mask: Mask): Generator<number> {
  for (let i = 0; i < mask.data.length; i++) if (mask.data[i]) yield i;
}

export const area = (mask: Mask): number => mask.data.reduce((sum, value) => sum + value, 0);

export function boundsOf({ width, height, data }: Mask): { left: number; top: number; right: number; bottom: number } | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let i = 0; i < data.length; i++) {
    if (!data[i]) continue;
    const x = i % width;
    const y = (i - x) / width;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return right < 0 ? null : { left, top, right, bottom };
}

/** Grows a mask by a square of this radius. */
export function grow(mask: Mask, radius: number): Mask {
  const pass = (from: Uint8Array, step: number, length: number, lines: number, lineStep: number) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < lines; line++) {
      let last = -Infinity;
      for (let k = 0; k < length; k++) {
        const i = line * lineStep + k * step;
        if (from[i]) last = k;
        if (k - last <= radius) to[i] = 1;
      }
      last = Infinity;
      for (let k = length - 1; k >= 0; k--) {
        const i = line * lineStep + k * step;
        if (from[i]) last = k;
        if (last - k <= radius) to[i] = 1;
      }
    }
    return to;
  };
  const { width, height } = mask;
  return { width, height, data: pass(pass(mask.data, 1, width, height, width), width, height, width, 1) };
}

const median = (values: number[]): number => values.sort((p, q) => p - q)[values.length >> 1] ?? 0;

/**
 * How a unit separates from the ground right around it, in light and dark only.
 * The same measure as the art team's benchmark scene, so the two agree.
 */
export function separation(picture: Picture, unit: Mask): { gap: number; outline: number } {
  const near = grow(unit, 3);
  const far = grow(near, 16);
  const outside = grow({ ...unit, data: unit.data.map((value) => 1 - value) }, 4);
  const body: number[] = [];
  const ground: number[] = [];
  const edge: number[] = [];
  unit.data.forEach((value, i) => {
    if (!value && !(far.data[i] && !near.data[i])) return;
    const l = labAt(picture, i)[0];
    if (value) {
      body.push(l);
      if (outside.data[i]) edge.push(l);
    } else ground.push(l);
  });
  const around = median(ground);
  return {
    gap: Math.abs(median(body) - around),
    outline: edge.filter((l) => Math.abs(l - around) > 12).length / Math.max(1, edge.length),
  };
}

/** Share of two outlines that does not overlap once both are the same height, standing on the same spot. */
export function shapeDifference(first: Mask, second: Mask): number {
  const size = 64;
  const normal = (mask: Mask) => {
    const out = new Uint8Array(size * size * 4);
    const box = boundsOf(mask);
    if (!box) return out;
    const scale = (box.bottom - box.top + 1) / size;
    const middle = (box.left + box.right + 1) / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size * 4; x++) {
        const fromX = Math.floor(middle + (x + 0.5 - size * 2) * scale);
        const fromY = Math.floor(box.top + (y + 0.5) * scale);
        if (fromX >= 0 && fromX < mask.width) out[y * size * 4 + x] = mask.data[fromY * mask.width + fromX]!;
      }
    }
    return out;
  };
  const [a, b] = [normal(first), normal(second)];
  let both = 0;
  let either = 0;
  a.forEach((value, i) => {
    both += value & b[i]!;
    either += value | b[i]!;
  });
  return either ? 1 - both / either : 0;
}

/** Share of the pixels where either unit stands that look clearly different between two pictures of the same spot. */
export function visibleChange(first: Picture, second: Picture, either: Mask, limit = 15): number {
  let changed = 0;
  for (const i of covered(either)) if (difference(labAt(first, i), labAt(second, i)) > limit) changed++;
  return changed / Math.max(1, area(either));
}

/** Pixels that differ by more than `limit` between two pictures of the same spot, for each of these kinds of sight. */
export function changedPixels(first: Picture, second: Picture, visions: readonly Vision[], limit: number): Mask {
  const { width, height } = first;
  const lab = ({ data }: Picture, i: number, vision: Vision) =>
    labOf(...seenAs(vision, LINEAR[data[i]!]!, LINEAR[data[i + 1]!]!, LINEAR[data[i + 2]!]!));
  const changed = Uint8Array.from({ length: width * height }, (_, pixel) => {
    const i = pixel * 4;
    if ([0, 1, 2].every((c) => first.data[i + c] === second.data[i + c])) return 0;
    return Number(visions.every((vision) => difference(lab(first, i, vision), lab(second, i, vision)) > limit));
  });
  return { width, height, data: changed };
}

/** Largest step between neighbouring stretches of a row of colors, and the largest one elsewhere. */
export function strongestStep(row: readonly Lab[], reach: number): { index: number; size: number; next: number } {
  const mean = (from: number, to: number): Lab => {
    const part = row.slice(from, to);
    const sum = (c: 0 | 1 | 2) => part.reduce((total, lab) => total + lab[c], 0) / part.length;
    return [sum(0), sum(1), sum(2)];
  };
  const steps = row.map((_, i) => (i < reach || i > row.length - reach ? 0 : difference(mean(i - reach, i), mean(i, i + reach))));
  const size = Math.max(...steps);
  const index = steps.indexOf(size);
  return { index, size, next: Math.max(0, ...steps.filter((_, i) => Math.abs(i - index) >= reach * 2)) };
}
