import { FIELD, buildSlotPosition, sideSign } from '@contracts';
import type { MatchState, Side } from '@contracts';
import { fromHtml, part } from './dom';
import type { HudView } from './match-view';

const SIDES = ['robots', 'nature'] as const;
const LAND: Record<Side, string> = { robots: '#4a515d', nature: '#2c4a35' };
const ROAD: Record<Side, string> = { robots: '#697180', nature: '#426a4a' };
const MARK: Record<Side, string> = { robots: '#fff3dc', nature: '#74e08c' };
const OUTLINE = '#12161c';

/**
 * Bottom left: the whole field from above. Robots are squares and nature is
 * round, so the sides differ by more than colour.
 */
export function createMinimap(): { element: HTMLElement; update(match: Readonly<MatchState>, view: HudView): void } {
  const element = fromHtml(
    '<section class="minimap plate" aria-label="Minimap"><canvas data-part="map"></canvas></section>',
  );
  element.style.setProperty('--aspect', String(FIELD.halfLength / FIELD.halfWidth));
  const canvas = part<HTMLCanvasElement>(element, 'map');
  const context = canvas.getContext('2d')!;
  let drawn = '';
  let width = 0;
  let height = 0;
  new ResizeObserver(([entry]) => {
    width = Math.round(entry!.contentRect.width * devicePixelRatio);
    height = Math.round(entry!.contentRect.height * devicePixelRatio);
  }).observe(canvas);

  /** Draws every mark of a side at once, with a dark edge that keeps a crowd readable. */
  function marks(side: Side, size: number, points: Iterable<{ x: number; z: number }>, edge: number): void {
    context.beginPath();
    for (const { x, z } of points) {
      if (side === 'robots') {
        context.rect(x - size / 2, z - size / 2, size, size);
      } else {
        context.moveTo(x + size * 0.56, z);
        context.arc(x, z, size * 0.56, 0, Math.PI * 2);
      }
    }
    context.lineWidth = edge * 2;
    context.strokeStyle = OUTLINE;
    context.stroke();
    context.fillStyle = MARK[side];
    context.fill();
  }

  return {
    element,
    update(match, { frontX, pushX, stripEdges }) {
      const state = `${match.tick} ${width} ${height}`;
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
      context.fillStyle = '#fff';
      context.fillRect(frontX - 0.4, -FIELD.halfWidth, 0.8, 2 * FIELD.halfWidth);
      for (const side of SIDES) {
        marks(side, 8, [{ x: sideSign(side) * FIELD.baseX, z: 0 }], 0.8);
        marks(side, 3.4, match.buildings.filter((b) => b.side === side).map((b) => buildSlotPosition(side, b.slot)), 0.5);
        marks(side, 2, match.units.filter((unit) => unit.side === side), 0.4);
      }
    },
  };
}
