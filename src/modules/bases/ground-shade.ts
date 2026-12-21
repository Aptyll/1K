import { FIELD } from '@contracts';
import type { Sprite, Vec3 } from '@contracts';

/** Linear. Deep green, so that it darkens grass of any shade. */
const SHADE: Vec3 = [0.012, 0.03, 0.012];
const BLOBS = 5;
/** Metres towards the camera, which sees a building's foot only on that side. */
const FORWARD = 0.5;

/**
 * A soft, uneven patch of darker grass, so that a building looks settled. Each plot has a patch of its own shape. It never
 * reaches the road, and the curbs hide what lies under them.
 */
export function groundShade(plot: number, { position: [x, , z], scale }: { position: Vec3; scale: number }): Sprite[] {
  return Array.from({ length: BLOBS }, (_, blob) => {
    // Fixed numbers from -1 to 1 without a visible pattern.
    const uneven = (salt: number): number => Math.sin(plot * 12.9 + blob * 78.2 + salt * 37.7);
    const angle = ((blob + 0.3 * uneven(1)) / BLOBS) * Math.PI * 2;
    const away = (1.55 + 0.35 * uneven(2)) * scale;
    const width = (4.2 + uneven(3)) * scale;
    const across = z + FORWARD * scale + Math.sin(angle) * away;
    return {
      shape: 'glow',
      facing: 'ground',
      position: [x + Math.cos(angle) * away * 1.4, 0.02, Math.sign(z) * Math.max(Math.abs(across), FIELD.laneHalfWidth + width / 2)],
      size: [width, width * 0.8],
      turn: angle,
      color: SHADE,
      opacity: 0.95,
    };
  });
}
