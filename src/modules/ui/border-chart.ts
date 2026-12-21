import type { Side } from '@contracts';
import { fromHtml, part, setText } from './dom';
import { SIGIL } from './icons';
import { formatTime } from './match-view';
import type { Story } from './match-story';

/** Two times closer than this share of the width would run into each other, so the later one is left out. */
const TIME_GAP = 0.09;

/**
 * How much land each side held over the match, with the player's own side at the
 * bottom, and a mark where a shield broke, in the shape of the side that lost it.
 */
export function createBorderChart(): { element: HTMLElement; draw(story: Story, localSide: Side): void } {
  const element = fromHtml(`
    <figure class="history">
      <figcaption>Land held, and shields broken</figcaption>
      <div class="plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path data-part="own"/></svg>
        <div data-part="marks"></div>
      </div>
    </figure>`);
  const own = part<SVGPathElement>(element, 'own');
  const plot = own.closest<HTMLElement>('.plot')!;
  const marks = part(element, 'marks');
  return {
    element,
    draw({ border, shields }, localSide) {
      const enemy = localSide === 'robots' ? 'nature' : 'robots';
      plot.dataset.enemy = enemy;
      own.dataset.side = localSide;
      const top = (robots: number) => 100 * (localSide === 'robots' ? 1 - robots : robots);
      let path = 'M0 100';
      border.forEach(({ at, robots }, i) => (path += i ? `H${at * 100}V${top(robots)}` : `V${top(robots)}`));
      own.setAttribute('d', `${path}H100V100Z`);
      let labelled = -Infinity;
      marks.replaceChildren(
        ...shields.map(({ side, at, clock }) => {
          const mark = fromHtml(`<span class="broken"><i class="sigil" data-side="${side}">${SIGIL[side]}</i><time></time></span>`);
          mark.style.left = `${at * 100}%`;
          if (at - labelled >= TIME_GAP) {
            setText(mark.querySelector('time')!, formatTime(clock));
            labelled = at;
          }
          return mark;
        }),
      );
    },
  };
}
