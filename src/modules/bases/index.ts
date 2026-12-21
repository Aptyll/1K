import { FIELD, buildingPose, sideSign } from '@contracts';
import type { GameModule, Side, Vec3 } from '@contracts';
import { FallingBuildings } from './falling';
import { RisingBuildings } from './rising';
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
    const falling = new FallingBuildings();
    const rising = new RisingBuildings();
    const trackers = { robots: new ShieldTracker(), nature: new ShieldTracker() };
    return {
      matchStarted() {
        falling.clear();
        rising.clear();
      },
      frame({ match, time, events }) {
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

        rising.update(events, time);
        for (const building of [...match.buildings, ...falling.update(events, match.buildings, time)]) {
          const { type, side, plot, shielded, level } = building;
          const moment = rising.moment(building, time);
          const tint = moment?.tint ?? (shielded ? shieldGlow(side, time, plot) : undefined);
          const stance = { ...buildingPose(building), ...(tint && { tint }), ...(moment && { scale: moment.scale }) };
          scene.draw({ visual: type, ...stance });
          // Each level adds a part of its own on top of the ones before. The newest one grows out of the building.
          for (let part = 2; part <= level; part++) {
            scene.draw({ visual: `${type}-${part}`, ...stance, ...(moment && part === level && { scale: moment.part }) });
          }
        }
      },
    };
  },
} satisfies GameModule;
