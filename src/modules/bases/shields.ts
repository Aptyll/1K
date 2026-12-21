export const SHIELDS = 3;
/** Seconds a shield stays up after it breaks, while light is pulled into the heart. The blast effect then replaces it. */
export const CRACK_SECONDS = 0.25;

export interface ShieldView {
  /** Shields to draw. 1 stands nearest the enemy and always breaks first. */
  standing: number[];
  /** The one that is cracking right now. */
  cracking: number | null;
}

/** Follows one core's shields, so that a broken one lasts just long enough to be seen breaking. */
export class ShieldTracker {
  private left = SHIELDS;
  private brokeAt = -Infinity;

  update(shieldsLeft: number, time: number): ShieldView {
    if (shieldsLeft < this.left) this.brokeAt = time;
    // More shields than before means that a new match began.
    if (shieldsLeft > this.left) this.brokeAt = -Infinity;
    this.left = shieldsLeft;
    const standing = Array.from({ length: shieldsLeft }, (_, i) => SHIELDS - shieldsLeft + i + 1);
    const cracking = time - this.brokeAt < CRACK_SECONDS ? SHIELDS - shieldsLeft : null;
    return { standing, cracking };
  }
}
