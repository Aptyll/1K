/** When things happen inside a unit's clips, in seconds. */
export interface AttackClip {
  /** Length of the whole clip. */
  length: number;
  /** Moment the blow lands. */
  contact: number;
}

/**
 * Time inside the attack clip, so that the blow lands exactly when the rules
 * say it does. The rules report an attack at the moment of the hit, so the
 * wind-up for the next one has to start early, `interval` being the rhythm.
 *
 * Returns null while the unit should stand ready between two attacks.
 */
export function attackSeconds(clip: AttackClip, sinceHit: number, interval: number): number | null {
  const { length, contact } = clip;
  if (interval < length) {
    // Attacks faster than the clip: play it quicker, end to end.
    return (contact + (sinceHit * length) / interval) % length;
  }
  if (sinceHit < length - contact) return contact + sinceHit;
  const windUp = sinceHit - (interval - contact);
  if (windUp < 0) return null;
  // The next blow is late, for example because the target moved. Hold the wind-up at its peak.
  return Math.min(windUp, contact * 0.8);
}

/** Time inside a looping walk clip after walking `distance` metres, so that feet never slide. */
export const walkSeconds = (distance: number, metresPerSecond: number): number => distance / metresPerSecond;

/** The rules hold back the first blow of a fight this long. Matches `windupSeconds` in the rules' tuning. */
const FIRST_BLOW_DELAY = 0.4;

/** Time inside the attack clip before the first blow of a fight, wound up to land as that delay ends. */
export const firstBlowSeconds = (clip: AttackClip, sinceStart: number): number =>
  // Stops just short of the strike, so that the reported hit is what releases it.
  Math.min(sinceStart / FIRST_BLOW_DELAY, 0.8) * clip.contact;
