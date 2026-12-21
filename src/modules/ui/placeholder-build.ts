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
        const key = game.controls.keysOf(`build:${building}`)[0];
        button.textContent = `${name} (${cost})${key ? ` B, ${game.controls.keyLabel(key)}` : ''}`;
        button.onclick = () => game.controls.place(building);
        return button;
      }),
    );
  };
}
