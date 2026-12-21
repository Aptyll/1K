import { BUILD_SLOTS_PER_SIDE } from '@contracts';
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
          const taken = new Set(game.simulation.state.buildings.filter((b) => b.side === player.side).map((b) => b.slot));
          const slot = Array.from({ length: BUILD_SLOTS_PER_SIDE }, (_, i) => i).find((i) => !taken.has(i));
          if (slot !== undefined) game.send({ type: 'build', playerId: player.id, building, slot });
        };
        return button;
      }),
    );
  };
}
