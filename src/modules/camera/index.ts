import { FIELD, sideSign } from '@contracts';
import type { CameraInput, CameraRig, Game, GameModule, MatchState, ModuleInstance, ServiceFactories, Side } from '@contracts';
import { Rig } from './rig';
import { Shake } from './shake';

/** Opens with your base at one side and your half of the lane ahead of it. */
const OPENING_X = 38;
/** From 0 to 1. Only for the few biggest moments, so that they stay special. */
const IMPACT = { coreFalls: 1, shieldBreaks: 0.8, giantDies: 0.5 };

const rig = new Rig();
const shake = new Shake();
/** Nobody here plays this match, as behind the lobby, and nobody has moved the camera since it began. */
let watching = false;

const isAsking = (input: CameraInput): boolean =>
  Boolean(input.scrollX || input.scrollZ || input.dragX || input.dragY || input.zoom || input.rotate || input.reset || input.lookAt);

function createCamera(canvas: HTMLCanvasElement, { controls, settings }: Parameters<ServiceFactories['camera']>[1]): CameraRig {
  return {
    update(dt) {
      // After a pause, as when the tab was hidden, carry on instead of leaping.
      const step = Math.min(dt, 0.1);
      const input = controls.takeCameraInput();
      if (isAsking(input)) watching = false;
      const view = rig.update(step, input, { width: canvas.clientWidth, height: canvas.clientHeight });
      return settings.current.interface.reduceMotion ? view : shake.apply(view, step);
    },
  };
}

/** Between the leading units of each side. */
function frontOf({ units }: Readonly<MatchState>): number {
  const placesOf = (wanted: Side) => units.filter(({ side }) => side === wanted).map(({ x }) => x);
  return (Math.max(-FIELD.baseX, ...placesOf('robots')) + Math.min(FIELD.baseX, ...placesOf('nature'))) / 2;
}

function start(game: Game): ModuleInstance {
  function open(): void {
    const { setup, localPlayerId } = game.session;
    const player = setup.players.find(({ id }) => id === localPlayerId);
    watching = player?.control !== 'human';
    rig.open(player && !watching ? sideSign(player.side) * OPENING_X : frontOf(game.simulation.state));
  }
  open();

  return {
    matchStarted: open,
    frame({ dt, match, events }) {
      if (watching) rig.drift(frontOf(match), dt);
      for (const event of events) {
        if (event.type === 'match-won' && event.reason === 'core') shake.hit(IMPACT.coreFalls);
        if (event.type === 'shield-broken' && rig.sees(sideSign(event.side) * FIELD.baseX)) shake.hit(IMPACT.shieldBreaks);
        if (event.type === 'unit-died' && event.unit.role === 'giant' && rig.sees(event.unit.x)) shake.hit(IMPACT.giantDies);
      }
    },
  };
}

export default { id: 'camera', services: { camera: createCamera }, start } satisfies GameModule;
