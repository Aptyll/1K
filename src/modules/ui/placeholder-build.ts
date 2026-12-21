import { PLOT_COUNT } from '@contracts';
import type { Game } from '@contracts';

/** Placeholder: one button per building, until the building panel replaces it. Returns a refresh function. */
export function createBuildButtons(game: Game, layer: HTMLElement): () => void {
  const bar = document.createElement('div');
  bar.className = 'build-placeholder';
  layer.append(bar);
  const localPlayer = () => game.simulation.state.players.find(({ id }) => id === game.session.localPlayerId);

  return () => {
    const options = game.simulation.buildOptions.filter(({ side }) => side === localPlayer()?.side);
    bar.replaceChildren(
      ...options.map(({ building, name, cost }) => {
        const button = document.createElement('button');
        button.textContent = `${name} (${cost})`;
        button.onclick = () => {
          const player = localPlayer();
          if (!player) return;
          // Nearest to the border, until plots can be clicked.
          const middle = PLOT_COUNT / 2;
          const [plot] = Array.from({ length: PLOT_COUNT }, (_, i) => i)
            .filter((i) => !game.simulation.previewBuild(player.id, building, i).problem)
            .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
          if (plot !== undefined) game.send({ type: 'build', playerId: player.id, building, plot });
        };
        return button;
      }),
    );
  };
}
