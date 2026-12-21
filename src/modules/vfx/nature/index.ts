import { headingOf } from '@contracts';
import type { UnitState, Vec3 } from '@contracts';
import type { EffectPlayer, Paint } from '../player';
import type { Attack, SideEffects } from '../side';
import { mix } from '../motion';
import { blast, bud, burst, fall, flightTime, heal, lob, nick, sweep } from './effects';

/** Beyond this many metres an attack is thrown instead of struck. */
const REACH = 3.5;
/** Metres. The rules have no area damage yet, so for now this is only a look. */
const BURST_RADIUS = 1.6;
/** Beyond this much crowding, landing marks are left out: a floor full of rings says nothing. */
const ROOM_FOR_MARKS = 0.8;

/** Units that mow down everything in front of them, by id. The rules do not say yet how a unit attacks. */
const SWEEPERS: ReadonlySet<string> = new Set(['nature-giant']);
/** Metres. */
const SWEEP_REACH = 4.2;
const SWEEP_HEIGHT = 1.1;
/** Metres. Agreed with the robots' blast. */
const BLAST_RADIUS = 14;

/** Bulk next to a runner. A stand-in, until visuals say how big they are. */
const sizeOf = ({ maxHp }: Readonly<UnitState>): number => Math.min(2, Math.max(0.9, Math.sqrt(maxHp / 85)));
const seedFrom = (player: EffectPlayer): number => Math.floor(player.random(0, 1e9));

function strike(player: EffectPlayer, { from, to }: Attack, range: number): void {
  // On the near face of the target and towards the camera, where it can be seen.
  const contact = range < 0.01 ? 0 : Math.max(0, range - 0.5) / range;
  const at: Vec3 = [mix(from[0], to[0], contact), to[1], mix(from[2], to[2], contact) + 0.35];
  player.play(nick(at, 1, seedFrom(player)));
}

function sweepAcross(player: EffectPlayer, { from, to }: Attack): void {
  const heading = headingOf(to[0] - from[0], to[2] - from[2]);
  player.play(sweep([from[0], SWEEP_HEIGHT, from[2]], heading, SWEEP_REACH, seedFrom(player), player.detail()), { priority: 'event' });
}

function throwPod(player: EffectPlayer, { from, to }: Attack, range: number): void {
  const [dx, dz] = [(to[0] - from[0]) / range, (to[2] - from[2]) / range];
  const landing: Vec3 = [to[0], 0, to[2]];
  const detail = player.detail();
  player.play(lob([from[0] + dx * 0.5, from[1] * 1.1, from[2] + dz * 0.5], landing, 1.3, BURST_RADIUS, seedFrom(player), detail, detail > ROOM_FOR_MARKS));
  player.after(flightTime(range), () => player.play(burst(landing, 1.2, BURST_RADIUS, seedFrom(player), detail)));
}

function mend(player: EffectPlayer, unit: Readonly<UnitState>): void {
  let last: Vec3 = [unit.x, 0, unit.z];
  const spot = (paint: Paint): Vec3 => {
    const view = paint.unit(unit.id);
    return (last = view ? [view.x, 0, view.z] : last);
  };
  player.play(heal(spot, sizeOf(unit), seedFrom(player), player.detail()));
}

export default {
  attacked(player, attack) {
    const range = Math.hypot(attack.to[0] - attack.from[0], attack.to[2] - attack.from[2]);
    if (SWEEPERS.has(attack.attackerType)) sweepAcross(player, attack);
    else if (range > REACH) throwPod(player, attack, range);
    else strike(player, attack, range);
  },
  spawned(player, unit) {
    player.play(bud([unit.x, 0, unit.z], sizeOf(unit), seedFrom(player), player.detail()), { priority: 'event' });
  },
  died(player, unit) {
    player.play(fall([unit.x, 0, unit.z], sizeOf(unit), seedFrom(player), player.detail()), { priority: 'event' });
  },
  healed: mend,
  previews: {
    heal: (player, { unit }) => mend(player, unit),
    sweep: (player, { unit, enemy }) => sweepAcross(player, { attackerId: unit.id, attackerType: unit.type, from: [unit.x, 1, unit.z], to: [enemy.x, 1, enemy.z] }),
    // The rules have no core shields yet, so this is the only place to see one break.
    blast: (player, { unit }) => player.play(blast([unit.x, 0, unit.z], BLAST_RADIUS, seedFrom(player), player.detail()), { priority: 'event' }),
  },
} satisfies SideEffects;
