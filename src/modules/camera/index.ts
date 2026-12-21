import { FIELD, sideSign } from '@contracts';
import type { CameraInput, CameraRig, Frame, Game, GameModule, ServiceFactories } from '@contracts';
import { Rig } from './rig';
import { Shake } from './shake';

/** Opens with your base at one side and your half of the lane ahead of it. */
const OPENING_X = 38;
const BASE_HIT = 0.35;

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
function frontOf({ units }: Frame): number {
  const robots = units.filter(({ state }) => state.side === 'robots').map(({ x }) => x);
  const nature = units.filter(({ state }) => state.side === 'nature').map(({ x }) => x);
  return (Math.max(-FIELD.baseX, ...robots) + Math.min(FIELD.baseX, ...nature)) / 2;
}

function start(game: Game) {
  let opening = true;
  return {
    matchStarted() {
      opening = true;
    },
    frame(frame: Frame) {
      if (opening) {
        opening = false;
        const { setup, localPlayerId } = game.session;
        const player = setup.players.find(({ id }) => id === localPlayerId);
        watching = player?.control !== 'human';
        rig.open(player && !watching ? sideSign(player.side) * OPENING_X : frontOf(frame));
      }
      if (watching) rig.drift(frontOf(frame), frame.dt);

      for (const event of frame.events) {
        if (event.type === 'match-won') shake.hit(1);
        else if (event.type === 'base-hit' && rig.sees(sideSign(event.side) * FIELD.baseX)) shake.hit(BASE_HIT);
      }
    },
  };
}

export default { id: 'camera', services: { camera: createCamera }, start } satisfies GameModule;
