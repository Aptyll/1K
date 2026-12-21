import type { DrawItem, GameModule, Vec3 } from '@contracts';

interface Spark {
  from: Vec3;
  to: Vec3;
  age: number;
  life: number;
  scale: number;
}

const between = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Placeholder: a spark flies from attacker to target, and a burst marks a death. */
export default {
  id: 'vfx',
  start({ scene }) {
    let sparks: Spark[] = [];
    return {
      matchStarted: () => void (sparks = []),
      frame({ dt, events }) {
        for (const event of events) {
          if (event.type === 'unit-attacked') {
            sparks.push({ from: [event.fromX, 1, event.fromZ], to: [event.toX, 1, event.toZ], age: 0, life: 0.18, scale: 1 });
          } else if (event.type === 'unit-died') {
            const { x, z } = event.unit;
            for (let i = 0; i < 8; i++) {
              const angle = (i / 8) * Math.PI * 2;
              sparks.push({ from: [x, 0.8, z], to: [x + Math.cos(angle) * 2, 1.8, z + Math.sin(angle) * 2], age: 0, life: 0.45, scale: 1.4 });
            }
          }
        }
        sparks = sparks.filter((spark) => (spark.age += dt) < spark.life);
        for (const { from, to, age, life, scale } of sparks) {
          const t = age / life;
          const item: DrawItem = {
            visual: 'fx-spark',
            position: [between(from[0], to[0], t), between(from[1], to[1], t), between(from[2], to[2], t)],
            scale: scale * (1 - t * 0.6),
          };
          scene.draw(item);
        }
      },
    };
  },
} satisfies GameModule;
