import type { GameModule } from '@contracts';
import { DemoPlatform } from './demo-platform';
import { createScreen } from './screen';
import { createBackdropSession } from './session';

/** Opens the lobby over a match the computer plays against itself, until the player starts one. */
export default {
  id: 'lobby',
  start(game) {
    // A seed in the address asks for one particular match, for tests and screenshots.
    if (new URLSearchParams(location.search).has('seed')) return;

    let playing = false;
    let resultShown = false;
    let backdropPending = true;
    const openLobby = () => {
      playing = false;
      backdropPending = true;
      screen.showResult(null);
      screen.setOpen(true);
    };
    const screen = createScreen(game.overlay('lobby'), new DemoPlatform(), {
      matchStarting(session) {
        playing = true;
        resultShown = false;
        backdropPending = false;
        screen.showResult(null);
        screen.setOpen(false);
        game.startMatch(session);
      },
      back: openLobby,
    });
    screen.setOpen(true);

    return {
      matchLeft() {
        openLobby();
        return true;
      },
      frame({ match }) {
        if (backdropPending || (!playing && match.winner)) {
          backdropPending = false;
          game.startMatch(createBackdropSession());
        } else if (playing && match.winner && !resultShown) {
          resultShown = true;
          const { setup, localPlayerId } = game.session;
          const won = setup.players.some(({ id, side }) => id === localPlayerId && side === match.winner);
          screen.showResult(won ? 'You won' : 'You lost');
        }
      },
    };
  },
} satisfies GameModule;
