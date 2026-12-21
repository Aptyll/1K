import { offScreen } from './fights';
import type { Point } from './fights';

/** How long a ping shows, in seconds, and how long its ring takes to close in on the point. */
const PING = { shows: 4, ring: 0.8 };
/** How often the key is taught in one match. */
const TIPS = 3;

export interface Ping extends Point {
  /** From 0, a wide ring, to 1, closed in on the point. */
  closed: number;
}

/** The last alert, for a ping on the minimap, and whether to teach the key that jumps to it. */
export class Pings {
  private at: Point | null = null;
  /** Null until it has been shown once, so that a slow frame cannot use up its time. */
  private age: number | null = null;
  private tips = 0;
  private tipShows = false;
  private knowsKey = false;

  /** `corners` are from `cameraCorners`. There is nothing to jump to if the point is already in view. */
  add(at: Point, corners: readonly Point[]): void {
    this.at = at;
    this.age = null;
    this.tipShows = !this.knowsKey && this.tips < TIPS && offScreen(at, corners) !== null;
    if (this.tipShows) this.tips++;
  }

  /** The player pressed the key, so there is nothing left to teach. */
  keyUsed(): void {
    if (!this.at) return;
    this.knowsKey = true;
    this.tipShows = false;
  }

  /** For a new match. A player who knows the key still does. */
  reset(): void {
    this.at = null;
    this.tips = 0;
    this.tipShows = false;
  }

  read(dt: number): { ping: Ping | null; showsTip: boolean } {
    this.age = this.age === null ? 0 : this.age + dt;
    if (this.age >= PING.shows) this.at = null;
    if (!this.at) return { ping: null, showsTip: false };
    return { ping: { ...this.at, closed: (this.age / PING.ring) % 1 }, showsTip: this.tipShows };
  }
}
