import type { CameraView, Side, Vec3 } from '@contracts';

/** Something on the field that can be clicked, as an upright capsule. */
export interface Target {
  id: number;
  type: string;
  kind: 'unit' | 'building';
  side: Side;
  /** Whether the local player gives it orders. */
  own: boolean;
  /** Whether it is on the local player's side. */
  friendly: boolean;
  x: number;
  z: number;
  radius: number;
  height: number;
  /** 0 to 1, or null if it has no health. */
  health: number | null;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Converts between the world and CSS pixels for one camera view and screen size. */
export class Projection {
  private readonly forward: Vec3;
  private readonly right: Vec3;
  private readonly up: Vec3;
  /** Pixels per metre at a distance of one metre. */
  private readonly focal: number;

  constructor(
    private readonly view: CameraView,
    private readonly width: number,
    private readonly height: number,
  ) {
    this.forward = unit(sub(view.target, view.eye));
    this.right = unit(cross(this.forward, [0, 1, 0]));
    this.up = cross(this.right, this.forward);
    this.focal = height / 2 / Math.tan(view.fovY / 2);
  }

  isInView(point: Vec3): boolean {
    const seen = this.toScreen(point);
    return seen !== null && seen.x >= 0 && seen.x <= this.width && seen.y >= 0 && seen.y <= this.height;
  }

  /** Null when the point is behind the camera. `scale` is pixels per metre there. */
  toScreen(point: Vec3): { x: number; y: number; scale: number } | null {
    const offset = sub(point, this.view.eye);
    const depth = dot(offset, this.forward);
    if (depth < 0.1) return null;
    const scale = this.focal / depth;
    return { x: this.width / 2 + dot(offset, this.right) * scale, y: this.height / 2 - dot(offset, this.up) * scale, scale };
  }

  toGround(x: number, y: number): { x: number; z: number } | null {
    const across = (x - this.width / 2) / this.focal;
    const above = (this.height / 2 - y) / this.focal;
    const ray = this.forward.map((f, i) => f + this.right[i]! * across + this.up[i]! * above) as [number, number, number];
    if (ray[1] > -1e-4) return null;
    const distance = -this.view.eye[1] / ray[1];
    return { x: this.view.eye[0] + ray[0] * distance, z: this.view.eye[2] + ray[2] * distance };
  }

  /** A target's outline on screen: a line from foot to head, and how far it reaches around that. */
  private outline({ x, z, radius, height }: Target) {
    const foot = this.toScreen([x, Math.min(radius, height / 2), z]);
    const head = this.toScreen([x, Math.max(height - radius, height / 2), z]);
    return foot && head && { foot, head, reach: radius * foot.scale };
  }

  /** The target under a point, or null. Small ones stay clickable when zoomed out. */
  pick(targets: Iterable<Target>, x: number, y: number): Target | null {
    let best: Target | null = null;
    let nearest = 1;
    for (const target of targets) {
      const shape = this.outline(target);
      if (!shape) continue;
      const { foot, head } = shape;
      const [dx, dy] = [head.x - foot.x, head.y - foot.y];
      const along = Math.min(1, Math.max(0, ((x - foot.x) * dx + (y - foot.y) * dy) / (dx * dx + dy * dy || 1)));
      const distance = Math.hypot(x - foot.x - dx * along, y - foot.y - dy * along) / Math.max(shape.reach, 10);
      if (distance < nearest) [best, nearest] = [target, distance];
    }
    return best;
  }

  /** Every target that a box on the screen touches. */
  inBox(targets: Iterable<Target>, box: Rect): Target[] {
    return [...targets].filter((target) => {
      const shape = this.outline(target);
      if (!shape) return false;
      const { foot, head, reach } = shape;
      return (
        Math.max(foot.x, head.x) + reach >= box.left && Math.min(foot.x, head.x) - reach <= box.right &&
        Math.max(foot.y, head.y) + reach >= box.top && Math.min(foot.y, head.y) - reach <= box.bottom
      );
    });
  }
}
