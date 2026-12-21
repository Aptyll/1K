/**
 * World conventions. 1 unit = 1 metre. Right-handed, Y up.
 *
 *   +X  right, towards nature's base (robots start on the left, at -X)
 *   +Y  up, with the ground surface at Y = 0
 *   +Z  towards the camera
 *
 * Heading is a rotation about Y in radians. A model is authored facing +Z, so
 * heading 0 faces the camera, +PI/2 faces right and -PI/2 faces left.
 */
export type Vec3 = readonly [x: number, y: number, z: number];

export type Side = 'robots' | 'nature';

export const FIELD = {
  /** The field runs from x = -halfLength to +halfLength. */
  halfLength: 60,
  /** Units fight inside |z| <= laneHalfWidth. */
  laneHalfWidth: 6,
  /**
   * Each environment module dresses the lane and yards, |z| <= halfWidth, on its
   * own half (robots x < 0, nature x > 0). The battlefield module dresses what lies beyond.
   */
  halfWidth: 19,
  /** Bases stand at x = -baseX (robots) and x = +baseX (nature). */
  baseX: 52,
} as const;

/**
 * The land is cut into strips across the lane. One border splits it: robots hold every strip to its
 * left, nature every strip to its right. The border always lies between two strips.
 */
/** The `homeStrips` nearest each core never change sides, so there is always somewhere to build. */
export const LAND = { strips: 14, stripWidth: 7, plotsPerStrip: 3, bridgeStrips: 2, homeStrips: 3 } as const;

/** Every strip has two plots beyond the lane for unit buildings, and one low plot by the camera for a harvester. */
export const PLOT_Z = [-15.5, -9.5, 9.5] as const;
export const PLOT_COUNT = LAND.strips * LAND.plotsPerStrip;

/** Plots 0-2 are on the leftmost strip, 3-5 on the next, and so on. Within a strip: far, middle, near the camera. */
export const plotStrip = (plot: number): number => Math.floor(plot / LAND.plotsPerStrip);
export const isHarvesterPlot = (plot: number): boolean => plot % LAND.plotsPerStrip === 2;
/** -1 for robots (left), +1 for nature (right). */
export const sideSign = (side: Side): -1 | 1 => (side === 'robots' ? -1 : 1);

export const stripCentreX = (strip: number): number => (strip + 0.5 - LAND.strips / 2) * LAND.stripWidth;
/** The middle strips are a bridge. They change sides like any other, but nothing can be built on them. */
export const isBridge = (strip: number): boolean => Math.abs(strip + 0.5 - LAND.strips / 2) < LAND.bridgeStrips / 2;
/**
 * X where the land ends and the river gorge begins, at a given z. Between 5.3 and 7.3 m from the middle.
 * One bank is the other turned half way round.
 */
export const gorgeEdgeX = (z: number, bank: -1 | 1): number => {
  const along = z * bank;
  return bank * (6.3 + 0.7 * Math.sin(0.35 * along + 0.6) + 0.3 * Math.sin(0.83 * along + 2));
};
/** The river's surface. */
export const RIVER_Y = -8;
/** The road's posts stand on both curbs in the middle of every second strip, from each end of the bridge outwards. */
export const ROAD_POST_Z = FIELD.laneHalfWidth + 0.95;
export function roadPostXs(reach: number): number[] {
  const xs: number[] = [];
  for (let x = ((LAND.bridgeStrips + 1) / 2) * LAND.stripWidth; x < reach; x += 2 * LAND.stripWidth) xs.push(-x, x);
  return xs;
}
/** Centre of a plot. */
export const plotPosition = (plot: number): { x: number; z: number } => ({
  x: stripCentreX(plotStrip(plot)),
  z: PLOT_Z[plot % LAND.plotsPerStrip] ?? 0,
});
/** X of the border when robots hold this many strips. */
export const borderX = (robotStrips: number): number => (robotStrips - LAND.strips / 2) * LAND.stripWidth;

/** Heading that faces a ground direction. */
export const headingOf = (dirX: number, dirZ: number): number => Math.atan2(dirX, dirZ);
