import type { GameModule } from '@contracts';
import './hud.css';
import { MatchView } from './match-view';
import { createMinimap } from './minimap';
import { createAlert, createResult, createTeam, createWallet } from './panels';
import { createBuildButtons } from './placeholder-build';
import { createScoreboard } from './scoreboard';

/** The in-match HUD. It only reads the match, and leaves the mouse to the battlefield. */
export default {
  id: 'ui',
  start(game) {
    const layer = game.overlay('ui');
    const scoreboard = createScoreboard();
    const minimap = createMinimap();
    const panels = [createTeam(), createWallet(), createAlert(), createResult()];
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
