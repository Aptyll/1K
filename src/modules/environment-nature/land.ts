import type { DrawItem } from '@contracts';
import scenery from './scenery.json';

type Placed = [visual: string, x: number, z: number, heading: number, scale: number];

/**
 * The land on both banks. It belongs to neither army and never changes. `scenery.json` lists nature's bank, and the
 * robots' bank mirrors it, so neither side has a different view of its plots.
 */
export const LAND_ITEMS: readonly DrawItem[] = [
  { visual: 'field-meadow', position: [0, 0, 0] },
  { visual: 'field-meadow', position: [0, 0, 0], heading: Math.PI },
  ...(scenery as Placed[]).flatMap(([visual, x, z, heading, scale]): DrawItem[] => [
    { visual, position: [x, 0, z], heading, scale },
    { visual, position: [-x, 0, z], heading: -heading, scale },
  ]),
];
