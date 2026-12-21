import type { GameModule } from '@contracts';
import { createBar } from './bar';
import './build-panel.css';
import { createPlacement } from './placement';
import { createSelectionCard } from './selection-card';
import { Catalog, describeSelection } from './view';

/** Width of the minimap, the bar and the selection side by side, in widths of the bar. */
const ROW_WIDTH = 2.46;

/** The hints stop once the player owns this many buildings. */
const BUILDINGS_TO_LEARN = 3;

/** What players use to buy, place, upgrade and sell buildings, and to see what they have selected. */
export default {
  id: 'build-panel',
  start(game) {
    const { controls } = game;
    const layer = game.overlay('build-panel');
    const bar = createBar(game);
    const selection = createSelectionCard(game);
    const placement = createPlacement(game);
    layer.append(placement.element, bar.element, selection.element);
    // The size of the bar follows both the window and the player's interface size.
    const fit = new ResizeObserver(() => layer.classList.toggle('stacked', layer.clientWidth < bar.element.offsetWidth * ROW_WIDTH));
    fit.observe(layer);
    fit.observe(bar.element);

    let overPanel = false;
    for (const panel of [bar.element, selection.element]) {
      panel.addEventListener('pointerenter', () => (overPanel = true));
      panel.addEventListener('pointerleave', () => (overPanel = false));
    }

    let catalog: Catalog;
    let names: Map<string, string>;
    function matchStarted(): void {
      const { setup, localPlayerId } = game.session;
      const seat = setup.players.find(({ id }) => id === localPlayerId);
      catalog = new Catalog(game.simulation.buildOptions);
      names = new Map(setup.players.map(({ id, name }) => [id, name]));
      overPanel = false;
      // Nobody at this screen plays when the computer plays itself, as behind the lobby.
      layer.hidden = seat?.control !== 'human';
      if (seat) {
        layer.dataset.side = seat.side;
        bar.show(catalog, seat.side);
      }
    }
    matchStarted();

    /** Teaches a newcomer their first moves, and then stays quiet. */
    function hint(built: number): string {
      if (built >= BUILDINGS_TO_LEARN) return '';
      if (controls.mode.type === 'place') return 'Left click a marked plot to build. Right click cancels';
      if (controls.mode.type !== 'select') return 'Left click where to go. Right click cancels';
      if (controls.buildMenuOpen) return 'Press the letter of a building';
      return built ? '' : 'Pick a building, then a plot on your land. It sends units every wave';
    }

    return {
      matchStarted,
      frame({ match }) {
        if (layer.hidden) return;
        const { localPlayerId } = game.session;
        const player = match.players.find(({ id }) => id === localPlayerId);
        const playing = player !== undefined && !match.winner && !player.surrendered;
        bar.element.hidden = !playing;
        if (!playing) {
          selection.update(null, '');
          placement.hide();
          return;
        }
        bar.update(player, hint(match.buildings.filter(({ ownerId }) => ownerId === localPlayerId).length));
        const view = describeSelection(controls.selection, {
          match, catalog, localPlayerId, subgroup: controls.subgroup,
          preview: (building, plot) => game.simulation.previewBuild(localPlayerId, building, plot),
        });
        selection.update(view, view?.ownerId ? (names.get(view.ownerId) ?? '') : '');
        placement.update(match, catalog, overPanel);
      },
    };
  },
} satisfies GameModule;
