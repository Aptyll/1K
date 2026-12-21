import { FIELD } from '@contracts';
import type { Side } from '@contracts';
import { approach, fromHtml, part, setText } from './dom';
import { SIGIL } from './icons';
import { formatTime } from './match-view';
import type { HudView } from './match-view';

const SIDES = ['robots', 'nature'] as const;
const SHIELDS = 3;
/** A core at or below this share of its health is shown as in danger. */
const LOW_HEALTH = 0.3;

/** Core outlines. Both start at the top and run clockwise. */
const RING: Record<Side, string> = {
  robots: 'M28 3H39L53 17V39L39 53H17L3 39V17L17 3Z',
  nature: 'M28 3H53V28C53 43 43 53 28 53S3 43 3 28S13 3 28 3Z',
};
const SHIELD: Record<Side, string> = {
  robots: 'M4 1H10L14 5V13L10 17H4L0 13V5Z',
  nature: 'M14 1V9C14 14 11 17 7 17S0 14 0 9S4 1 14 1Z',
};

const core = (side: Side): string => `
  <div class="core" data-side="${side}" data-part="${side}">
    <svg class="ring" viewBox="0 0 56 56" aria-hidden="true">
      <path class="back" d="${RING[side]}"/>
      <path class="lost" data-part="lost" pathLength="100" d="${RING[side]}"/>
      <path class="left" data-part="left" pathLength="100" d="${RING[side]}"/>
    </svg>
    <span class="sigil">${SIGIL[side]}</span>
    <div class="facts">
      <strong data-part="hp"></strong>
      <span class="shields" data-part="shields" role="img">${`<svg viewBox="0 0 14 18"><path d="${SHIELD[side]}"/></svg>`.repeat(SHIELDS)}</span>
      <span class="names" data-part="names"></span>
      <span class="cornered" data-part="cornered"></span>
    </div>
  </div>`;

const toPercent = (x: number): number => ((x + FIELD.baseX) / (2 * FIELD.baseX)) * 100;

/** Positions an element between two points on the lane, given in metres. */
function span(element: HTMLElement, a: number, b: number): void {
  const [left, right] = [toPercent(Math.min(a, b)), toPercent(Math.max(a, b))];
  element.style.left = `${left.toFixed(2)}%`;
  element.style.width = `${(right - left).toFixed(2)}%`;
}

/** Top centre: the lane as one line, with a core at each end and the front where the sides meet. */
export function createScoreboard(): { element: HTMLElement; reset(): void; update(view: HudView, dt: number): void } {
  const element = fromHtml(`
    <section class="scoreboard" aria-label="Match">
      <svg class="shape" viewBox="0 0 860 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H860C860 48 840 80 794 80H34L0 46Z"/>
      </svg>
      ${core('robots')}
      <time data-part="time"></time>
      <div class="wave" data-part="wave"><i data-part="wave-fill"></i></div>
      <div class="line">
        <i class="robots" data-part="land"></i>
        <i class="gain" data-part="gain"></i>
        <i class="push" data-part="push"></i>
        <span data-part="edges"></span>
        <i class="middle"></i>
        <svg class="front" data-part="front" viewBox="0 0 24 24" aria-hidden="true">
          <path class="robots" d="M11 2v20L2 12z"/><path class="nature" d="M13 2c6 1 9 5 9 10s-3 9-9 10z"/>
        </svg>
      </div>
      ${core('nature')}
    </section>`);
  const time = part(element, 'time');
  const wave = part(element, 'wave');
  const waveFill = part(element, 'wave-fill');
  const land = part(element, 'land');
  const gain = part(element, 'gain');
  const push = part(element, 'push');
  const edges = part(element, 'edges');
  const marker = part<SVGElement>(element, 'front');
  const cores = SIDES.map((side) => {
    const root = part(element, side);
    return {
      side,
      root,
      hp: part(root, 'hp'),
      names: part(root, 'names'),
      shields: part(root, 'shields'),
      cornered: part(root, 'cornered'),
      left: part<SVGPathElement>(root, 'left'),
      lost: part<SVGPathElement>(root, 'lost'),
    };
  });
  let edgesShown = '';
  /** Null until the first frame of a match, so that nothing slides over from the match before. */
  let front: number | null = null;
  /** Follows the front slowly, so that the gap between them shows land that just changed hands. */
  let trail = 0;

  return {
    element,
    reset: () => void (front = null),
    update(view, dt) {
      setText(time, formatTime(view.clock));
      time.classList.toggle('ending', view.isCountdown && view.clock <= 30);
      wave.hidden = view.wave === null;
      if (view.wave !== null) waveFill.style.width = `${(view.wave * 100).toFixed(1)}%`;

      for (const { side, root, hp, names, shields, cornered, left, lost } of cores) {
        const state = view.sides[side];
        const share = state.maxHp > 0 ? state.hp / state.maxHp : 0;
        setText(hp, String(Math.ceil(state.hp)));
        setText(names, state.names.join(' + '));
        setText(cornered, state.cornered > 1 ? `Cornered +${Math.round((state.cornered - 1) * 100)}%` : '');
        shields.hidden = state.shields === null;
        if (state.shields !== null && shields.dataset.left !== String(state.shields)) {
          shields.dataset.left = String(state.shields);
          shields.setAttribute('aria-label', `${state.shields} of ${SHIELDS} shields left`);
          [...shields.children].forEach((shield, index) => shield.classList.toggle('broken', index >= state.shields!));
        }
        const dash = `${(share * 100).toFixed(1)} 100`;
        if (left.style.strokeDasharray !== dash) left.style.strokeDasharray = lost.style.strokeDasharray = dash;
        root.classList.toggle('low', share <= LOW_HEALTH);
        root.classList.toggle('hit', side === view.localSide && view.coreUnderAttack);
      }

      if (front === null) front = trail = view.frontX;
      front = approach(front, view.frontX, 4, dt);
      trail = approach(trail, front, 0.5, dt);
      span(land, -FIELD.baseX, front);
      span(gain, front, trail);
      gain.dataset.side = front > trail ? 'robots' : 'nature';
      span(push, view.frontX, view.pushX);
      push.dataset.side = view.pushX > view.frontX ? 'robots' : 'nature';
      marker.style.left = `${toPercent(front).toFixed(2)}%`;

      const edgesNow = view.stripEdges.join();
      if (edgesNow !== edgesShown) {
        edgesShown = edgesNow;
        edges.replaceChildren(
          ...view.stripEdges.map((x) => {
            const edge = document.createElement('i');
            edge.className = 'edge';
            edge.style.left = `${toPercent(x)}%`;
            return edge;
          }),
        );
      }
    },
  };
}
