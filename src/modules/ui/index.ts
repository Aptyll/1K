import type { GameModule } from '@contracts';
import './hud.css';
import { createFightMarker } from './fight-marker';
import { Fights } from './fights';
import { MatchView } from './match-view';
import { createMinimap } from './minimap';
import { createNotice, createResult, createTeam, createWallet } from './panels';
import { createScoreboard } from './scoreboard';

/** The in-match HUD. It only reads the match, and takes the mouse only on the minimap, the fight marker and the end screen. */
export default {
  id: 'ui',
  start(game) {
    const layer = game.overlay('ui');
    const scoreboard = createScoreboard();
    const showClock = () => layer.toggleAttribute('data-hide-clock', !game.settings.current.gameplay.matchClock);
    const minimap = createMinimap(game.controls);
    const team = createTeam();
    const wallet = createWallet();
    const fightMarker = createFightMarker(game.controls);
    const panels = [
      team,
      wallet,
      createNotice(),
      createResult((difficulty) => game.playAgain(difficulty), () => game.leaveMatch()),
    ];
    game.settings.subscribe(showClock);
    showClock();
    layer.append(scoreboard.element, minimap.element, fightMarker.element, ...panels.map(({ element }) => element));
    // Measured, because it depends on the window, the interface scale, and how much gold and which names there are.
    const keepClear = new ResizeObserver(() => {
      const [middle, half] = [layer.clientWidth / 2, scoreboard.element.offsetWidth / 2];
      const fits = team.element.offsetWidth <= middle - half && wallet.element.offsetLeft >= middle + half;
      layer.toggleAttribute('data-narrow', !fits);
    });
    for (const element of [layer, scoreboard.element, team.element, wallet.element]) keepClear.observe(element);
    const newMatchView = () => new MatchView(game.session, game.simulation.buildOptions);
    let matchView = newMatchView();
    let fights = new Fights();

    return {
      matchStarted() {
        matchView = newMatchView();
        fights = new Fights();
        scoreboard.reset();
        minimap.reset();
      },
      frame({ match, events, dt }) {
        const view = matchView.read(match, events);
        layer.dataset.side = view.localSide;
        scoreboard.update(view, dt);
        minimap.update(match, view, dt);
        fightMarker.update(view.winner ? [] : fights.read(match, events, view.localSide), view.frontX);
        for (const panel of panels) panel.update(view);
      },
    };
  },
} satisfies GameModule;
