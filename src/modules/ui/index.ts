import { PLOT_COUNT } from '@contracts';
import type { GameModule } from '@contracts';

/** Placeholder: base health, gold, and one button per building. */
export default {
  id: 'ui',
  start(game) {
    const layer = game.overlay('ui');
    const status = document.createElement('div');
    status.style.cssText = 'padding:14px;text-align:center;font-size:18px;text-shadow:0 1px 3px #000';
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;bottom:20px;width:100%;display:flex;gap:8px;justify-content:center';
    layer.append(status, bar);

    const localPlayer = () => game.simulation.state.players.find(({ id }) => id === game.session.localPlayerId);

    function showBuildButtons(): void {
      const options = game.simulation.buildOptions.filter(({ side }) => side === localPlayer()?.side);
      bar.replaceChildren(
        ...options.map(({ building, name, cost }) => {
          const button = document.createElement('button');
          button.textContent = `${name} (${cost})`;
          button.style.cssText = 'pointer-events:auto;padding:10px 18px;font-size:16px';
          button.onclick = () => {
            const player = localPlayer();
            if (!player) return;
            // Nearest to the border, until plots can be clicked.
            const middle = PLOT_COUNT / 2;
            const free = Array.from({ length: PLOT_COUNT }, (_, plot) => plot)
              .filter((plot) => !game.simulation.previewBuild(player.id, building, plot).problem)
              .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
            if (free[0] !== undefined) game.send({ type: 'build', playerId: player.id, building, plot: free[0] });
          };
          return button;
        }),
      );
    }
    showBuildButtons();

    return {
      matchStarted: showBuildButtons,
      frame({ match }) {
        const { robots, nature } = match.bases;
        const gold = Math.floor(localPlayer()?.gold ?? 0);
        const result = match.winner ? `  ·  ${match.winner} wins` : '';
        const text = `Robots ${robots.shields} shields  ·  Gold ${gold}  ·  Land ${match.land.border}  ·  Nature ${nature.shields} shields${result}`;
        if (status.textContent !== text) status.textContent = text;
      },
    };
  },
} satisfies GameModule;
