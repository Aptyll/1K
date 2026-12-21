import { buildingPose, headingOf } from '@contracts';
import type { BuildingState, Role, UnitState, Vec3 } from '@contracts';
import { mix } from '../motion';
import type { EffectPlayer, Paint } from '../player';
import type { Attack, Core, SideEffects, TowerShot } from '../side';
import { createPlaces } from './places';
import { blast, bud, burst, dart, fall, flightTime, heal, lob, nick, scatter, shieldHit, sweep, wilt } from './effects';

/** Beyond this much crowding, landing marks are left out: a floor full of rings says nothing. */
const ROOM_FOR_MARKS = 0.8;

/** Metres. The whip reaches its target, but never looks longer than the giant can reach. */
const SWEEP_REACH = { least: 2.8, most: 4.2 };
const SWEEP_HEIGHT = 1.1;
/** Nature's core turns this far, in radians, and these are places on its model before that. See the README of `bases`. */
const CORE_HEADING = -0.15;
const SEED: Vec3 = [-0.34, 2.17, -0.03];
/** The middles of the shields, by how many are left once that one has broken. */
const SHIELDS: readonly Vec3[] = [[0.54, 1.99, 0.55], [-0.44, 3.13, 0.1], [-1, 1.73, 0.48]];
/** Metres. A lost core destroys nobody else, so its last wave stays near. */
const LAST_WAVE = 9;

/** 1 for a unit about 2 m tall. */
const SIZES: Record<Role, number> = { runner: 0.8, shooter: 1, harvester: 1, tank: 1.5, giant: 2.2 };
const sizeOf = ({ role }: Readonly<UnitState>): number => SIZES[role];
const seedFrom = (player: EffectPlayer): number => Math.floor(player.random(0, 1e9));

/** Where a place on the core's model is in the world. */
const onCore = ({ x, z }: Pick<Core, 'x' | 'z'>, [right, up, front]: Vec3): Vec3 => {
  const [sin, cos] = [Math.sin(CORE_HEADING), Math.cos(CORE_HEADING)];
  return [x + right * cos + front * sin, up, z - right * sin + front * cos];
};

function strike(player: EffectPlayer, { from, to }: Attack, range: number): void {
  // On the near face of the target and towards the camera, where it can be seen.
  const contact = Math.max(0, range - 0.5) / range;
  const at: Vec3 = [mix(from[0], to[0], contact), to[1], mix(from[2], to[2], contact) + 0.35];
  player.play(nick(at, 1, seedFrom(player)));
}

function sweepAt(player: EffectPlayer, { from, to }: Attack, range: number): void {
  const heading = headingOf(to[0] - from[0], to[2] - from[2]);
  const reach = Math.min(SWEEP_REACH.most, Math.max(SWEEP_REACH.least, range + 0.5));
  player.play(sweep([from[0], SWEEP_HEIGHT, from[2]], heading, reach, seedFrom(player), player.detail()), { priority: 'event' });
}

/** Pods that land together share one ring and one burst. */
const takeMark = createPlaces(1.5, 0.4);
const takeBurst = createPlaces(1.5, 0.4);

/** Throws a pod from `from`, `size` wide, that bursts over `radius` metres. */
function throwPod(player: EffectPlayer, from: Vec3, to: Vec3, size: number, radius: number): void {
  const range = Math.max(0.1, Math.hypot(to[0] - from[0], to[2] - from[2]));
  const landing: Vec3 = [to[0], 0, to[2]];
  const detail = player.detail();
  const marked = detail > ROOM_FOR_MARKS && takeMark(player, landing);
  player.play(lob(from, landing, size, radius, seedFrom(player), detail, marked));
  player.after(flightTime(range), () => {
    const seed = seedFrom(player);
    player.play(takeBurst(player, landing) ? burst(landing, size, radius, seed, detail) : scatter(landing, size, radius, seed));
  });
}

function shoot(player: EffectPlayer, { from, to, splash }: Attack, range: number): void {
  const [dx, dz] = [(to[0] - from[0]) / range, (to[2] - from[2]) / range];
  throwPod(player, [from[0] + dx * 0.5, from[1] * 1.1, from[2] + dz * 0.5], to, 1.25, splash || 1.7);
}

/** Groves shoot a thorn at one enemy. The core throws a pod, because its shot hurts everyone near. */
function defend(player: EffectPlayer, { from, to, by, splash }: TowerShot): void {
  if (by === 'core') {
    throwPod(player, onCore({ x: from[0], z: from[2] }, SEED), to, 1.5, splash);
    return;
  }
  const thorn = dart(from, to);
  player.play(thorn);
  player.after(thorn.life, () => player.play(nick(to, 1, seedFrom(player))));
}

function mend(player: EffectPlayer, unit: Readonly<UnitState>): void {
  let last: Vec3 = [unit.x, 0, unit.z];
  const spot = (paint: Paint): Vec3 => {
    const view = paint.unit(unit.id);
    return (last = view ? [view.x, 0, view.z] : last);
  };
  player.play(heal(spot, sizeOf(unit), seedFrom(player), player.detail()));
}

function collapse(player: EffectPlayer, building: Readonly<BuildingState>): void {
  const { position, ...stance } = buildingPose(building);
  // Each level adds a part of its own, as the bases module draws them.
  const parts = [building.type];
  for (let part = 2; part <= building.level; part++) parts.push(`${building.type}-${part}`);
  player.play(wilt(parts, stance, position, seedFrom(player), player.detail()), { priority: 'event' });
}

export default {
  attacked(player, attack) {
    const range = Math.max(0.1, Math.hypot(attack.to[0] - attack.from[0], attack.to[2] - attack.from[2]));
    if (attack.attacker.role === 'giant') sweepAt(player, attack, range);
    else if (attack.attacker.role === 'shooter') shoot(player, attack, range);
    else strike(player, attack, range);
  },
  defended: defend,
  spawned(player, unit) {
    player.play(bud([unit.x, 0, unit.z], sizeOf(unit), seedFrom(player), player.detail()), { priority: 'event' });
  },
  died(player, unit) {
    player.play(fall([unit.x, 0, unit.z], sizeOf(unit), seedFrom(player), player.detail()), { priority: 'event' });
  },
  buildingLost: collapse,
  healed: mend,
  coreHit(player, core, shields) {
    player.play(shieldHit(onCore(core, SHIELDS[Math.max(0, shields - 1)]!)));
  },
  coreBlast(player, core, { radius, shieldsLeft }) {
    const reach = shieldsLeft > 0 ? radius : LAST_WAVE;
    player.play(blast(onCore(core, SEED), onCore(core, SHIELDS[shieldsLeft]!), reach, seedFrom(player), player.detail()), { priority: 'event' });
  },
  previews: {
    heal: (player, { unit }) => mend(player, unit),
    grove: (player, { unit, enemy }) => defend(player, { by: 'building', from: [unit.x, 3.2, unit.z], to: [enemy.x, 1, enemy.z], splash: 0 }),
  },
} satisfies SideEffects;
