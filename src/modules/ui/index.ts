import type { GameModule } from '@contracts';
import './hud.css';
import { MatchView } from './match-view';
import { createMinimap } from './minimap';
import { createAlert, createResult, createTeam, createWallet } from './panels';
import { createBuildButtons } from './placeholder-build';
import { createScoreboard } from './scoreboard';

/** The in-match HUD. It only reads the match, and takes the mouse only on the minimap. */
export default {
  id: 'ui',
  start(game) {
    const layer = game.overlay('ui');
    const scoreboard = createScoreboard();
    const showClock = () => layer.toggleAttribute('data-hide-clock', !game.settings.current.gameplay.matchClock);
    const minimap = createMinimap(game.controls);
    const panels = [createTeam(), createWallet(), createAlert(), createResult()];
    game.settings.subscribe(showClock);
    showClock();
    layer.append(scoreboard.element, minimap.element, ...panels.map(({ element }) => element));
    const refreshBuildButtons = createBuildButtons(game, layer);
    refreshBuildButtons();
    let matchView = new MatchView(game.session);

    return {
      matchStarted() {
        matchView = new MatchView(game.session);
        refreshBuildButtons();
      },
      frame({ match, events, dt }) {
        const view = matchView.read(match, events);
        layer.dataset.side = view.localSide;
        scoreboard.update(view, dt);
        minimap.update(match, view);
        for (const panel of panels) panel.update(view);
      },
    };
  },
} satisfies GameModule;
