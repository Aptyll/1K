import { headingOf } from '@contracts';
import type { CommandChannel, Game, MatchSession, ModuleInstance, Side, UnitState, UnitView } from '@contracts';
import { createPlayer } from './player';
import type { SideEffects } from './side';

/**
 * Shows effects without waiting for them to happen in a match.
 *
 *   ?fx=robots-strike   one effect, repeating: <side>-<name>
 *   ?fx=robots          every effect of a side, side by side
 *   ?fx=battle          a match between two computer players, to see a crowd
 *   &speed=0.25         slow motion
 *
 * Every side has: strike (2 m), bolt (6 m), cannon (12 m), spawn, death, and its own `previews`.
 */
const ATTACKS: Record<string, number> = { strike: 2, bolt: 6, cannon: 12 };
const PERIOD = 2.2;

const silent = (): CommandChannel => ({ send() {}, poll: () => [], close() {} });
const session = (players: MatchSession['setup']['players']): MatchSession => ({
  setup: { seed: 7, players },
  localPlayerId: '',
  commands: silent(),
});

export function createStage(game: Game, effects: Record<Side, SideEffects>): ModuleInstance | undefined {
  const query = new URLSearchParams(location.search);
  const wanted = query.get('fx');
  if (!wanted) return undefined;
  if (wanted === 'battle') {
    // Modules are still starting, and a match may only be replaced once they have.
    queueMicrotask(() => game.startMatch(session([
      { id: 'a', name: 'Robots', side: 'robots', control: 'bot' },
      { id: 'b', name: 'Nature', side: 'nature', control: 'bot' },
    ])));
    return undefined;
  }

  const [side, only] = wanted.split('-') as [Side, string | undefined];
  if (!(side in effects)) throw new Error(`?fx=${wanted} must start with robots or nature`);
  const all = [...Object.keys(ATTACKS), 'spawn', 'death', ...Object.keys(effects[side].previews ?? {})];
  const names = only ? [only] : all;
  if (only && !all.includes(only)) throw new Error(`${side} has no effect "${only}". It has: ${all.join(', ')}`);
  queueMicrotask(() => game.startMatch(session([])));

  const speed = Number(query.get('speed') ?? 1);
  const player = createPlayer(game.scene);
  const visualOf = (prefix: string) => [...game.visuals.values()].find(({ id, kind }) => kind === 'unit' && id.startsWith(prefix))?.id ?? 'missing';
  const visuals: Record<Side, string> = { robots: visualOf('robot-'), nature: visualOf('nature-') };

  function unit(id: number, unitSide: Side, x: number, z: number): UnitState {
    return { id, type: visuals[unitSide], side: unitSide, x, z, dirX: unitSide === 'robots' ? 1 : -1, dirZ: 0, hp: 60, maxHp: 60, action: 'attack' };
  }
  const spots = names.map((name, index) => {
    const z = (index - (names.length - 1) / 2) * 3.4;
    const gap = ATTACKS[name] ?? 4;
    const direction = side === 'robots' ? 1 : -1;
    const enemySide: Side = side === 'robots' ? 'nature' : 'robots';
    return { name, unit: unit(index * 2 + 1, side, (-gap / 2) * direction, z), enemy: unit(index * 2 + 2, enemySide, (gap / 2) * direction, z) };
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
          if (name in ATTACKS) own.attacked(player, { attackerId: actor.id, attackerType: actor.type, from: [actor.x, 1, actor.z], to: [enemy.x, 1, enemy.z] });
          else if (name === 'spawn') own.spawned(player, actor);
          else if (name === 'death') own.died(player, actor);
          else own.previews?.[name]?.(player, spot);
        }
      }
      for (const { state, x, z } of views) {
        game.scene.draw({ visual: state.type, position: [x, 0, z], heading: headingOf(state.dirX, state.dirZ) });
      }
      player.frame(dt * speed, views);
    },
  };
}
