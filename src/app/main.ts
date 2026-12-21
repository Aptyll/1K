import type { Game, MatchSession, ModuleInstance } from '@contracts';
import { createGallery } from './gallery';
import { createLocalSession } from './local-channel';
import { MatchRunner } from './match-runner';
import { collectServices, loadModules, loadVisuals } from './registry';

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const overlays = document.querySelector<HTMLElement>('#overlays')!;
  const query = new URLSearchParams(location.search);

  const modules = loadModules();
  const visuals = loadVisuals();
  const services = collectServices(modules.values());
  const renderer = await services.renderer(canvas);
  const lighting = services.lighting();
  await renderer.load([...visuals.values()]);

  if (query.get('view') === 'gallery') {
    const drawGallery = createGallery(visuals, renderer, lighting, query);
    runEveryFrame((time) => drawGallery(time));
    return;
  }

  const camera = services.camera(canvas);
  const layers = new Map<string, HTMLElement>();
  const instances: ModuleInstance[] = [];
  const newMatch = (session: MatchSession) => new MatchRunner(session, services.simulation);
  let match = newMatch(createLocalSession(Number(query.get('seed') ?? Date.now() % 1_000_000)));

  const game: Game = {
    scene: renderer.scene,
    visuals,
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

  runEveryFrame((time, dt) => {
    const { units, events } = match.advance(dt);
    const frame = { time, dt, match: match.simulation.state, units, events };
    for (const instance of instances) instance.frame?.(frame);
    renderer.render(camera.update(dt), lighting.update(time));
  });
}

function runEveryFrame(draw: (time: number, dt: number) => void): void {
  const startedAt = performance.now();
  let last = startedAt;
  const tick = (now: number) => {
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
