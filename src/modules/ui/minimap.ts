import { FIELD, plotPosition, sideSign } from '@contracts';
import type { Controls, MatchState, Side } from '@contracts';
import { cameraCorners } from './camera-corners';
import { fromHtml, part, setText } from './dom';
import type { HudView } from './match-view';
import { Pings } from './pings';

const SIDES = ['robots', 'nature'] as const;
const LAND: Record<Side, string> = { robots: '#4a515d', nature: '#2c4a35' };
const ROAD: Record<Side, string> = { robots: '#697180', nature: '#426a4a' };
const MARK: Record<Side, string> = { robots: '#fff3dc', nature: '#74e08c' };
const FRONT: Record<Side, string> = { robots: '#f0762f', nature: '#ff6db6' };
const OUTLINE = '#12161c';
const PING = '#ff6a55';

/**
 * Bottom left: the whole field from above. Robots are squares and nature is
 * round, so the sides differ by more than colour. Left click or drag moves the
 * camera, and other clicks go to the selection, as on the field. A ring closes
 * in on each alert, and a tip above the map names the key that jumps to it.
 */
export function createMinimap(controls: Controls): {
  element: HTMLElement;
  update(match: Readonly<MatchState>, view: HudView, dt: number): void;
  /** Forgets the alerts of the last match. */
  reset(): void;
} {
  const element = fromHtml(
    `<div class="map">
      <p class="tip" data-part="tip" role="status" hidden>Under attack. Press <kbd data-part="key"></kbd> to look</p>
      <section class="minimap plate" aria-label="Minimap" data-part="plate"><canvas data-part="map"></canvas></section>
    </div>`,
  );
  const tip = part(element, 'tip');
  const key = part(element, 'key');
  part(element, 'plate').style.setProperty('--aspect', String(FIELD.halfLength / FIELD.halfWidth));
  const canvas = part<HTMLCanvasElement>(element, 'map');
  const context = canvas.getContext('2d')!;
  const seen = () => cameraCorners(controls.view, innerWidth / innerHeight);
  const pings = new Pings();
  controls.onAlert((at) => pings.add(at, seen()));
  controls.on('camera-alert', () => pings.keyUsed());
  let drawn = '';
  let width = 0;
  let height = 0;
  new ResizeObserver(([entry]) => {
    width = Math.round(entry!.contentRect.width * devicePixelRatio);
    height = Math.round(entry!.contentRect.height * devicePixelRatio);
  }).observe(canvas);

  const groundAt = ({ clientX, clientY }: PointerEvent): { x: number; z: number } => {
    const box = canvas.getBoundingClientRect();
    const across = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    const down = Math.min(1, Math.max(0, (clientY - box.top) / box.height));
    return { x: (across * 2 - 1) * FIELD.halfLength, z: (down * 2 - 1) * FIELD.halfWidth };
  };
  let movingCamera = false;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    const { x, z } = groundAt(event);
    if (controls.clickGround(x, z, event.button === 0 ? 'left' : 'right', event.shiftKey)) return;
    movingCamera = true;
    canvas.setPointerCapture(event.pointerId);
    controls.lookAt(x, z);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!movingCamera) return;
    const { x, z } = groundAt(event);
    controls.lookAt(x, z);
  });
  canvas.addEventListener('lostpointercapture', () => (movingCamera = false));
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Draws every mark of a side at once, with a dark edge that keeps a crowd readable. */
  function marks(side: Side, size: number, points: Iterable<{ x: number; z: number }>, edge: number, fill = MARK[side]): void {
    context.beginPath();
    for (const { x, z } of points) {
      if (side === 'robots') {
        context.rect(x - size / 2, z - size / 2, size, size);
      } else {
        context.moveTo(x + size * 0.56, z);
        context.arc(x, z, size * 0.56, 0, Math.PI * 2);
      }
    }
    if (edge) {
      context.lineWidth = edge * 2;
      context.strokeStyle = OUTLINE;
      context.stroke();
    }
    context.fillStyle = fill;
    context.fill();
  }

  return {
    element,
    reset: () => pings.reset(),
    update(match, { frontX, pushX, stripEdges }, dt) {
      const { ping, showsTip } = pings.read(dt);
      const alertKey = controls.keysOf('camera-alert')[0];
      tip.hidden = !showsTip || !alertKey;
      if (alertKey) setText(key, controls.keyLabel(alertKey));
      const { eye, target, fovY } = controls.view;
      const state = [match.tick, width, height, ...eye, ...target, fovY, ping?.closed].join();
      if (state === drawn || !width) return;
      drawn = state;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      // From here on, draw in metres.
      const scale = width / (2 * FIELD.halfLength);
      context.setTransform(scale, 0, 0, scale, width / 2, height / 2);
      for (const side of SIDES) {
        const from = side === 'robots' ? -FIELD.halfLength : frontX;
        const to = side === 'robots' ? frontX : FIELD.halfLength;
        context.fillStyle = LAND[side];
        context.fillRect(from, -FIELD.halfWidth, to - from, 2 * FIELD.halfWidth);
        context.fillStyle = ROAD[side];
        context.fillRect(from, -FIELD.laneHalfWidth, to - from, 2 * FIELD.laneHalfWidth);
      }
      context.fillStyle = 'rgb(18 22 28 / 0.35)';
      for (const x of stripEdges) context.fillRect(x - 0.2, -FIELD.laneHalfWidth, 0.4, 2 * FIELD.laneHalfWidth);
      context.fillStyle = 'rgb(255 255 255 / 0.35)';
      context.fillRect(frontX, -FIELD.halfWidth, pushX - frontX, 2 * FIELD.halfWidth);
      // In the colours of the scoreboard's marker, so that it is not mistaken for the camera's outline.
      context.fillStyle = FRONT.robots;
      context.fillRect(frontX - 0.9, -FIELD.halfWidth, 0.9, 2 * FIELD.halfWidth);
      context.fillStyle = FRONT.nature;
      context.fillRect(frontX, -FIELD.halfWidth, 0.9, 2 * FIELD.halfWidth);
      for (const side of SIDES) {
        marks(side, 8, [{ x: sideSign(side) * FIELD.baseX, z: 0 }], 0.8);
        marks(side, 3.4, match.buildings.filter((b) => b.side === side).map((b) => plotPosition(b.plot)), 0.5);
        marks(side, 2, match.units.filter((unit) => unit.side === side && unit.role !== 'giant'), 0.4);
      }
      // Last, so that no crowd hides them. The dark middle tells them from buildings.
      for (const side of SIDES) {
        const giants = match.units.filter((unit) => unit.side === side && unit.role === 'giant');
        marks(side, 5, giants, 0.6);
        marks(side, 1.8, giants, 0, OUTLINE);
      }
      context.beginPath();
      for (const { x, z } of seen()) context.lineTo(x, z);
      context.closePath();
      context.lineWidth = 1.8;
      context.strokeStyle = OUTLINE;
      context.stroke();
      context.lineWidth = 0.8;
      context.strokeStyle = '#fff';
      context.stroke();
      if (!ping) return;
      const still = document.documentElement.hasAttribute('data-reduce-motion');
      context.beginPath();
      context.arc(ping.x, ping.z, still ? 7 : 14 - 10 * ping.closed, 0, Math.PI * 2);
      context.lineWidth = 3;
      context.strokeStyle = OUTLINE;
      context.stroke();
      context.lineWidth = 1.6;
      context.strokeStyle = PING;
      context.stroke();
    },
  };
}
