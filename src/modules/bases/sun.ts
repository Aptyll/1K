/** Metres from the ground to the sun's centre. The same number is in tools/art/bases.py. */
export const SUN_HEIGHT = 3.02;
/** The ring of flames leans towards the camera, so that it frames the sun's core from above. */
const TILT = (36 * Math.PI) / 180;
const TURNS_PER_SECOND = 0.07;

/** Turns the flames about their own leaning axis: a turn about Y, then the lean about X, as a draw item's three angles. */
export function sunPose(time: number): { heading: number; pitch: number; roll: number } {
  const spin = time * TURNS_PER_SECOND * 2 * Math.PI;
  const [sinSpin, cosSpin, sinTilt, cosTilt] = [Math.sin(spin), Math.cos(spin), Math.sin(TILT), Math.cos(TILT)];
  return {
    heading: Math.atan2(sinSpin, cosTilt * cosSpin),
    pitch: Math.asin(sinTilt * cosSpin),
    roll: Math.atan2(sinTilt * sinSpin, cosTilt),
  };
}
