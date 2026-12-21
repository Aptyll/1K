import { headingOf } from '@contracts';
import type { CommandChannel, Game, MatchSession, ModuleInstance, Side, UnitState, UnitView } from '@contracts';
import { createPlayer } from './player';
import type { EffectPlayer } from './player';
import type { SideEffects } from './side';

/**
 * Shows effects without waiting for them to happen in a match.
 *
 *   ?fx=robots-strike   one effect, repeating: <side>-<name>
 *   ?fx=robots          every effect of a side, side by side
 *   ?fx=battle          two armies face to face, attacking and dying. &count=200 sets how many units
 *   &speed=0.25         slow motion
 *
 * Every side has: strike (2 m), bolt (6 m), cannon (12 m), spawn, death, and its own `previews`.
 */
const ATTACKS: Record<string, number> = { strike: 2, bolt: 6, cannon: 12 };
const PERIOD = 2.2;

const silent = (): CommandChannel => ({ send() {}, poll: () => [], close() {} });
const EMPTY_MATCH: MatchSession = { setup: { seed: 1, players: [] }, localPlayerId: '', commands: silent() };

const makeUnit = (game: Game, id: number, side: Side, x: number, z: number): UnitState => ({
  id,
  type: [...game.visuals.values()].find((visual) => visual.kind === 'unit' && visual.id.startsWith(side === 'robots' ? 'robot-' : 'nature-'))?.id ?? 'missing',
  side, x, z,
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

function attack(effects: SideEffects, player: EffectPlayer, { id, type, x, z }: UnitState, target: UnitState): void {
  effects.attacked(player, { attackerId: id, attackerType: type, from: [x, 1, z], to: [target.x, 1, target.z] });
}

/** The hard case for readability: ranks that never stop fighting. About one attack in eight kills, and one unit in twelve is heavy. */
function createBattle(game: Game, effects: Record<Side, SideEffects>, speed: number, count: number): ModuleInstance {
  const player = createPlayer(game.scene);
  const rows = 11;
  const fighters = Array.from({ length: count }, (_, i) => {
    const side: Side = i % 2 ? 'nature' : 'robots';
    const place = Math.floor(i / 2);
    const x = (1.1 + Math.floor(place / rows) * 1.7 + player.random(-0.3, 0.3)) * (side === 'robots' ? -1 : 1);
    const unit = makeUnit(game, i + 1, side, x, ((place % rows) - (rows - 1) / 2) * 1.6 + player.random(-0.4, 0.4));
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
        if (Math.abs(target.unit.x - unit.x) > 8 && unit.id % 24 > 1) continue;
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

  const [side, only] = wanted.split('-') as [Side, string | undefined];
  if (!(side in effects)) throw new Error(`?fx=${wanted} must start with robots or nature`);
  const all = [...Object.keys(ATTACKS), 'spawn', 'death', ...Object.keys(effects[side].previews ?? {})];
  const names = only ? [only] : all;
  if (only && !all.includes(only)) throw new Error(`${side} has no effect "${only}". It has: ${all.join(', ')}`);

  const player = createPlayer(game.scene);
  const spots = names.map((name, index) => {
    const z = (index - (names.length - 1) / 2) * 3.4;
    const gap = ATTACKS[name] ?? 4;
    const direction = side === 'robots' ? 1 : -1;
    const enemySide: Side = side === 'robots' ? 'nature' : 'robots';
    return { name, unit: makeUnit(game, index * 2 + 1, side, (-gap / 2) * direction, z), enemy: makeUnit(game, index * 2 + 2, enemySide, (gap / 2) * direction, z) };
  });

  let time = PERIOD - 0.4;
  let shown = 0;
  return {
    frame({ dt }) {
      time += dt * speed;
      const round = Math.floor(time / PERIOD);
      const age = time % PERIOD;
      const views: UnitView[] = [];
      for (const { name, unit: actor, enemy } of spots) {
        const absent = (name === 'death' && age < 1.4 && round > 0) || (name === 'spawn' && (age > 1.8 || round === 0));
        const present = absent ? [enemy] : [actor, enemy];
        views.push(...present.map((state) => ({ state, x: state.x, z: state.z })));
      }
      if (round > shown) {
        shown = round;
        for (const spot of spots) {
          const { name, unit: actor, enemy } = spot;
          const own = effects[side];
          if (name in ATTACKS) attack(own, player, actor, enemy);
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
