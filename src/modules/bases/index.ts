import { FIELD, plotPosition, sideSign } from '@contracts';
import type { GameModule, Side, Vec3 } from '@contracts';
import { shieldGlow } from './shield-glow';
import { ShieldTracker } from './shields';
import { SUN_HEIGHT, sunPose } from './sun';

/** A core turns only partly towards the enemy, so that the camera sees its heart and all three shields. */
const CORES = {
  robots: { base: 'robot-base', shield: 'robot-shield', heading: 0.4 },
  nature: { base: 'nature-base', shield: 'nature-shield', heading: -0.15 },
} as const satisfies Record<Side, unknown>;
const SIDES = ['robots', 'nature'] as const;
const corePosition = (side: Side): Vec3 => [sideSign(side) * FIELD.baseX, 0, 0];

/** Buildings open towards the lane and the camera, turned a little towards the enemy. */
const buildingHeading = (side: Side): number => -sideSign(side) * 0.35;

/** Kept small enough that a full base never hides the row behind it, or outshines the units. */
const BUILDING_SCALE = { 1: 0.78, 2: 0.86, 3: 0.94 } as const;

/** Slow pulse while a core cannot be hurt. */
const safeTint = (time: number): Vec3 => {
  const glow = 1.25 + 0.25 * Math.sin(time * 5);
  return [glow, glow, glow];
};
const CRACKING_TINT: Vec3 = [2.5, 2.5, 2.5];

/** Draws both cores with their shields, and every building in the match. */
export default {
  id: 'bases',
  start({ scene }) {
    scene.addStatic(SIDES.map((side) => ({ visual: CORES[side].base, position: corePosition(side), heading: CORES[side].heading })));
    const trackers = { robots: new ShieldTracker(), nature: new ShieldTracker() };
    return {
      frame({ match, time }) {
        for (const side of SIDES) {
          const { shield, heading } = CORES[side];
          const { shields, safeUntilTick } = match.bases[side];
          const { standing, cracking } = trackers[side].update(shields, time);
          const tint = match.tick < safeUntilTick ? safeTint(time) : undefined;
          for (const number of standing) {
            scene.draw({ visual: `${shield}-${number}`, position: corePosition(side), heading, ...(tint && { tint }) });
          }
          if (cracking) scene.draw({ visual: `${shield}-${cracking}`, position: corePosition(side), heading, tint: CRACKING_TINT });
        }
        const [x, , z] = corePosition('robots');
        scene.draw({ visual: 'robot-sun', position: [x, SUN_HEIGHT, z], ...sunPose(time) });

        for (const { type, side, plot, level, shielded } of match.buildings) {
          const { x, z } = plotPosition(plot);
          scene.draw({
            visual: type, position: [x, 0, z], heading: buildingHeading(side), scale: BUILDING_SCALE[level],
            ...(shielded && { tint: shieldGlow(side, time, plot) }),
          });
        }
      },
    };
  },
} satisfies GameModule;
