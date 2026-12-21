import { headingOf } from '@contracts';
import type { CommandChannel, Game, MatchSession, ModuleInstance, Role, Side, UnitState, UnitView, Vec3 } from '@contracts';
import { BODY, WEAPON } from './heights';
import { createPlayer } from './player';
import type { EffectPlayer } from './player';
import type { Core, SideEffects } from './side';

/**
 * Shows effects without waiting for them to happen in a match.
 *
 *   ?fx=robots-strike   one effect, repeating: <side>-<name>
 *   ?fx=robots          every effect of a side, side by side
 *   ?fx=battle          two armies face to face, attacking and dying. &count=200 sets how many units
 *   &speed=0.25         slow motion
 *
 * Every side has: strike (a tank), bolt (a shooter), arc (a bolt that jumps on), cannon (a giant), spawn, death,
 * core-hit, core-blast, and its own `previews`.
 */
const ATTACKS: Record<string, { range: number; role: Role }> = {
  strike: { range: 2, role: 'tank' },
  bolt: { range: 7, role: 'shooter' },
  arc: { range: 7, role: 'shooter' },
  cannon: { range: 9, role: 'giant' },
};
/** Where the arc preview jumps to, from its target. */
const JUMPS = [[2.2, -2.1], [4.4, 0.2]] as const;
const BLAST_RADIUS = 35;
/** Seconds into the blast when its attackers die. */
const CLEARED_AT = 0.3;
/** Attackers round a core at the centre of the stage. */
const AROUND_CORE = [[5, -3], [5.4, 0], [5, 3], [7.4, -4], [7.8, -1.4], [7.6, 1.6], [7.2, 4.4], [10, -2.6], [10.4, 0.6], [9.8, 3.4]] as const;
const PERIOD = 2.4;

const silent = (): CommandChannel => ({ send() {}, poll: () => [], close() {} });
const EMPTY_MATCH: MatchSession = { setup: { seed: 1, players: [] }, localPlayerId: '', commands: silent() };

const makeUnit = (id: number, side: Side, role: Role, x: number, z: number): UnitState => ({
  id,
  type: `${side === 'robots' ? 'robot' : 'nature'}-${role}`,
  side, role, x, z,
  ownerId: '',
  order: 'march',
  goal: null,
  dirX: side === 'robots' ? 1 : -1,
  dirZ: 0,
  hp: 60,
  maxHp: 60,
  action: 'attack',
});

function drawUnits(game: Game, views: readonly UnitView[]): void {
  for (const { state, x, z } of views) {
    game.scene.draw({ visual: state.type, position: [x, 0, z], heading: headingOf(state.dirX, state.dirZ) });
  }
}

function attack(effects: SideEffects, player: EffectPlayer, attacker: UnitState, target: UnitState, jumps: readonly Vec3[] = []): void {
  effects.attacked(player, { attacker, from: [attacker.x, WEAPON[attacker.role], attacker.z], to: [target.x, BODY[target.role], target.z], jumps });
}

/** The hard case for readability: ranks that never stop fighting. About one attack in eight kills, and one unit in twelve is heavy. */
function createBattle(game: Game, effects: Record<Side, SideEffects>, speed: number, count: number): ModuleInstance {
  const player = createPlayer(game.scene);
  const rows = 7;
  const fighters = Array.from({ length: count }, (_, i) => {
    const side: Side = i % 2 ? 'nature' : 'robots';
    const place = Math.floor(i / 2);
    const role: Role = i % 24 < 2 ? 'giant' : (['tank', 'runner', 'shooter'] as const)[i % 3]!;
    const x = (1.1 + Math.floor(place / rows) * 1.9 + player.random(-0.3, 0.3)) * (side === 'robots' ? -1 : 1);
    const unit = makeUnit(i + 1, side, role, x, ((place % rows) - (rows - 1) / 2) * 1.6 + player.random(-0.4, 0.4));
    return { unit, readyIn: player.random(0, 1), goneFor: 0 };
  });
  return {
    frame({ dt: realTime }) {
      const dt = realTime * speed;
      for (const fighter of fighters) {
        const { unit } = fighter;
        if (fighter.goneFor > 0) {
          fighter.goneFor -= dt;
          continue;
        }
        fighter.readyIn -= dt;
        if (fighter.readyIn > 0) continue;
        fighter.readyIn = player.random(0.8, 1.2);
        const targets = fighters.filter((other) => other.unit.side !== unit.side && other.goneFor <= 0 && Math.abs(other.unit.z - unit.z) < 2.5);
        const target = targets.sort((a, b) => Math.abs(a.unit.x) - Math.abs(b.unit.x))[0];
        if (!target) continue;
        // Units far behind the front only fire if they are heavy. The rest wait their turn, as in a match.
        if (Math.abs(target.unit.x - unit.x) > 8 && unit.role !== 'giant') continue;
        attack(effects[unit.side], player, unit, target.unit);
        if (player.random() < 0.12) {
          target.goneFor = 1.3;
          effects[target.unit.side].died(player, target.unit);
        }
      }
      const views = fighters.filter(({ goneFor }) => goneFor <= 0).map(({ unit }) => ({ state: unit, x: unit.x, z: unit.z }));
      drawUnits(game, views);
      player.frame(dt, views);
    },
  };
}

export function createStage(game: Game, effects: Record<Side, SideEffects>): ModuleInstance | undefined {
  const query = new URLSearchParams(location.search);
  const wanted = query.get('fx');
  if (!wanted) return undefined;
  // Modules are still starting, and a match may only be replaced once they have.
  queueMicrotask(() => game.startMatch(EMPTY_MATCH));
  const speed = Number(query.get('speed') ?? 1);
  if (wanted === 'battle') return createBattle(game, effects, speed, Number(query.get('count') ?? 120));

  const side = wanted.split('-')[0] as Side;
  const only = wanted.slice(side.length + 1);
  if (!(side in effects)) throw new Error(`?fx=${wanted} must start with robots or nature`);
  const all = [...Object.keys(ATTACKS), 'spawn', 'death', 'core-hit', 'core-blast', ...Object.keys(effects[side].previews ?? {})];
  // The core's effects are too big to stand in a row with the others.
  const names = only ? [only] : all.filter((name) => !name.startsWith('core'));
  if (only && !all.includes(only)) throw new Error(`${side} has no effect "${only}". It has: ${all.join(', ')}`);

  const player = createPlayer(game.scene);
  const spots = names.map((name, index) => {
    const z = (index - (names.length - 1) / 2) * 3.4;
    const { range: gap, role } = ATTACKS[name] ?? { range: 4, role: 'shooter' };
    const direction = side === 'robots' ? 1 : -1;
    const enemySide: Side = side === 'robots' ? 'nature' : 'robots';
    const enemy = makeUnit(index * 2 + 2, enemySide, 'shooter', (gap / 2) * direction, z);
    const offsets = name === 'arc' ? JUMPS : name.startsWith('core') ? AROUND_CORE : [];
    const crowd = offsets.map(([x, dz], k) => makeUnit(1000 + index * 50 + k, enemySide, 'shooter', (name === 'arc' ? enemy.x : 0) + x * direction, z + dz));
    return { name, unit: makeUnit(index * 2 + 1, side, role, (-gap / 2) * direction, z), enemy, crowd };
  });

  const core: Core = { x: 0, z: 0, towardsEnemy: side === 'robots' ? 1 : -1 };
  if (only.startsWith('core')) {
    game.scene.addStatic([{ visual: side === 'robots' ? 'robot-base' : 'nature-base', position: [0, 0, 0], heading: side === 'robots' ? 0.4 : -0.15 }]);
  }

  let time = PERIOD - 0.4;
  let shown = 0;
  return {
    frame({ dt }) {
      time += dt * speed;
      const round = Math.floor(time / PERIOD);
      const age = time % PERIOD;
      const views: UnitView[] = [];
      for (const { name, unit: actor, enemy, crowd } of spots) {
        if (name.startsWith('core')) {
          // The blast destroys its attackers, and they return for the next round.
          if (name === 'core-hit' || age < CLEARED_AT || age > 2) views.push(...crowd.map((state) => ({ state, x: state.x, z: state.z })));
          continue;
        }
        const absent = (name === 'death' && age < 1.4 && round > 0) || (name === 'spawn' && (age > 1.8 || round === 0));
        const present = absent ? [enemy] : [actor, enemy, ...crowd];
        views.push(...present.map((state) => ({ state, x: state.x, z: state.z })));
      }
      if (round > shown) {
        shown = round;
        for (const spot of spots) {
          const { name, unit: actor, enemy } = spot;
          const own = effects[side];
          if (name === 'arc') attack(own, player, actor, enemy, spot.crowd.map(({ x, z }) => [x, 1, z]));
          else if (name in ATTACKS) attack(own, player, actor, enemy);
          else if (name === 'core-hit') own.coreHit?.(player, core, 3 - (round % 3));
          else if (name === 'core-blast') {
            own.coreBlast?.(player, core, { radius: BLAST_RADIUS, shieldsLeft: (3 - (round % 3)) % 3 });
            player.after(CLEARED_AT, () => spot.crowd.forEach((attacker) => effects[attacker.side].died(player, attacker)));
          }
          else if (name === 'spawn') own.spawned(player, actor);
          else if (name === 'death') own.died(player, actor);
          else own.previews?.[name]?.(player, spot);
        }
      }
      drawUnits(game, views);
      player.frame(dt * speed, views);
    },
  };
}
