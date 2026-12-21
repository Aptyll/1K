import type { Game, PlayerState, Side } from '@contracts';
import { createButton, fromHtml, part, setHtml, setText } from './dom';
import { GOLD, roleIcon } from './icons';
import { describeShortfall, shortfall, waveText } from './view';
import type { Catalog } from './view';

interface Card {
  building: string;
  cost: number;
  element: HTMLButtonElement;
}

/** Bottom centre: one card per building, with its price, its key and a tooltip. */
export function createBar(game: Game) {
  const { controls } = game;
  const element = fromHtml(`
    <section class="bar" aria-label="Buildings">
      <p class="hint" data-part="hint" role="status"></p>
      <div class="tooltip" data-part="tooltip" role="tooltip" hidden></div>
      <div class="cards plate" data-part="cards"></div>
    </section>`);
  const tooltip = part(element, 'tooltip');
  const holder = part(element, 'cards');
  const menu = createButton('menu', '<span>Build</span><kbd data-part="key"></kbd>', () => controls.trigger('build-menu'));
  let cards: Card[] = [];
  let hovered: Card | null = null;
  let catalog: Catalog;

  function show(newCatalog: Catalog, side: Side): void {
    catalog = newCatalog;
    hovered = null;
    cards = catalog.ofSide(side).map(({ building, name, role, cost }) => {
      const card: Card = {
        building,
        cost,
        element: createButton(
          'card',
          `<kbd data-part="key"></kbd>${roleIcon(side, role)}<span class="name">${name}</span>
           <span class="cost">${GOLD}<b>${cost}</b></span>`,
          () => controls.trigger(`build:${building}`),
        ),
      };
      card.element.addEventListener('pointerenter', () => (hovered = card));
      card.element.addEventListener('pointerleave', () => {
        if (hovered === card) hovered = null;
      });
      return card;
    });
    holder.replaceChildren(menu, ...cards.map((card) => card.element));
  }

  function showTooltip(player: PlayerState): void {
    tooltip.hidden = !hovered;
    if (!hovered) return;
    const option = catalog.building(hovered.building)!;
    const { side } = option;
    const kind = (verb: string, role: typeof option.beats) => {
      const other = catalog.role(side === 'robots' ? 'nature' : 'robots', role);
      return other ? `<span class="kind">${verb} ${roleIcon(other.side, other.role)}<b>${other.name}</b></span>` : '';
    };
    const short = shortfall(player, option.cost);
    setHtml(
      tooltip,
      `<h3>${option.name}</h3>
       <p>${option.description}</p>
       ${option.spawns ? `<p>Sends <b>${option.count}</b> ${waveText(option.everyBeats)}</p>` : ''}
       ${option.beats ? `<p class="kinds">${kind('Beats', option.beats)}${kind('Falls to', option.losesTo)}</p>` : ''}
       ${short ? `<p class="short">${describeShortfall(short)}</p>` : ''}`,
    );
    const middle = hovered.element.offsetLeft + hovered.element.offsetWidth / 2 + holder.offsetLeft;
    tooltip.style.left = `${middle}px`;
  }

  return {
    element,
    show,
    update(player: PlayerState, hint: string): void {
      const { mode, buildMenuOpen } = controls;
      holder.classList.toggle('open', buildMenuOpen);
      const keyOf = (action: Parameters<typeof controls.keysOf>[0]) => controls.keyLabel(controls.keysOf(action)[0] ?? '');
      setText(part(menu, 'key'), keyOf('build-menu'));
      for (const { building, cost, element: card } of cards) {
        setText(part(card, 'key'), keyOf(`build:${building}`));
        card.classList.toggle('poor', player.gold < cost);
        card.classList.toggle('placing', mode.type === 'place' && mode.building === building);
      }
      showTooltip(player);
      setText(part(element, 'hint'), hovered ? '' : hint);
    },
  };
}
