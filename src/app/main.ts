import type { Game, MatchSession, ModuleInstance } from '@contracts';
import { createGallery } from './gallery';
import { loadOrder } from './load-order';
import { createLocalSession } from './local-channel';
import { MatchRunner } from './match-runner';
import { collectServices, loadModules, loadVisuals } from './registry';
import { createRematch } from './rematch';
import { createStats } from './stats';

/**
 * Address options, for looking at the game and testing it:
 *
 *   ?seed=<n>         play the same match again
 *   ?demo=<seconds>   two bots play, starting this far into the match
 *   ?stats=1          show the frame rate and loading time
 *   ?view=gallery     see gallery.ts
 */

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const overlays = document.querySelector<HTMLElement>('#overlays')!;
  const query = new URLSearchParams(location.search);

  const modules = loadModules();
  const visuals = loadVisuals();
  const services = collectServices(modules.values());
  const settings = services.settings();
  const renderer = await services.renderer(canvas, { materials: services.materials(), settings });
  const lighting = services.lighting();
  const all = [...visuals.values()];

  if (query.get('view') === 'gallery') {
    await renderer.load(all);
    const drawGallery = createGallery(visuals, renderer, lighting, query);
    runEveryFrame((time) => drawGallery(time));
    return;
  }

  const [first, ...later] = loadOrder(all);
  await renderer.load(first!);
  let before: Promise<void> | undefined;
  for (const group of later) before = renderer.load(group, before);

  const controls = services.controls(canvas, { settings });
  const camera = services.camera(canvas, { controls, settings });
  const layers = new Map<string, HTMLElement>();
  const instances: ModuleInstance[] = [];
  const newMatch = (session: MatchSession) => new MatchRunner(session, services.simulation);
  const demoSeconds = Number(query.get('demo'));
  let match = newMatch(createLocalSession(Number(query.get('seed') ?? Date.now() % 1_000_000), demoSeconds > 0));
  match.skip(demoSeconds);

  const game: Game = {
    scene: renderer.scene,
    visuals,
    settings,
    controls,
    audio: services.audio(),
    get session() {
      return match.session;
    },
    get simulation() {
      return match.simulation;
    },
    send: (command) => match.session.commands.send(command),
    startMatch(session) {
      match.session.commands.close();
      match = newMatch(session);
      for (const instance of instances) instance.matchStarted?.();
    },
    pause: () => match.pause(),
    leaveMatch() {
      const handled = instances.some((instance) => instance.matchLeft?.());
      if (!handled) game.startMatch(createLocalSession(Date.now() % 1_000_000));
    },
    playAgain(difficulty) {
      const rematch = createRematch(instances, match.session, Date.now() % 1_000_000, difficulty);
      if (rematch) game.startMatch(rematch);
    },
    overlay(moduleId) {
      let layer = layers.get(moduleId);
      if (!layer) {
        layer = document.createElement('div');
        layer.dataset.module = moduleId;
        layers.set(moduleId, layer);
        overlays.append(layer);
      }
      return layer;
    },
  };

  for (const module of modules.values()) {
    const instance = module.start?.(game);
    if (instance) instances.push(instance);
  }

  const updateStats = query.get('stats') ? createStats(game.overlay('stats')) : undefined;
  /** Clock of everything but the camera, so that effects and animations stop with the match. */
  let time = 0;
  runEveryFrame((_, realDt) => {
    const workStarted = performance.now();
    const dt = match.paused ? 0 : realDt;
    time += dt;
    const { units, events } = match.advance(dt);
    // First, so that everything drawn over the picture this frame uses the same view as the picture.
    const view = camera.update(realDt);
    controls.setView(view);
    const frame = { time, dt, match: match.simulation.state, units, events };
    for (const instance of instances) instance.frame?.(frame);
    renderer.render(view, lighting.update(time));
    updateStats?.(realDt, performance.now() - workStarted, units.length);
  }, () => settings.current.graphics.frameLimit);
}

function runEveryFrame(draw: (time: number, dt: number) => void, frameLimit = () => 0): void {
  const startedAt = performance.now();
  let last = startedAt;
  let nextAt = startedAt;
  const tick = (now: number) => {
    const limit = frameLimit();
    if (limit && now < nextAt) {
      requestAnimationFrame(tick);
      return;
    }
    // Counting from when this frame was due keeps the average right on any screen.
    if (limit) nextAt = Math.max(nextAt + 1000 / limit, now - 1000 / limit);
    try {
      // The first callback can carry a timestamp from before `startedAt`.
      draw(Math.max(now - startedAt, 0) / 1000, Math.max(now - last, 0) / 1000);
    } catch (error) {
      showFatal(error);
      return;
    }
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function showFatal(error: unknown): void {
  console.error(error);
  document.querySelector('#fatal')!.textContent = `The game could not run.\n\n${error instanceof Error ? error.message : error}`;
}

start().catch(showFatal);
