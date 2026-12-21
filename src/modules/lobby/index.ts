import type { GameModule, MatchSession } from '@contracts';
import { DemoPlatform } from './demo-platform';
import { createScreen } from './screen';
import { firstVisit } from './profile';
import { createBackdropSession, createFirstSession } from './session';

/**
 * Drops a newcomer straight into a match, with the lobby one click away. Everyone
 * else gets the lobby, over a match the computer plays against itself.
 */
export default {
  id: 'lobby',
  start(game) {
    // These ask for one particular match, for tests and screenshots.
    const query = new URLSearchParams(location.search);
    if (query.has('seed') || query.has('demo')) return;

    // Somebody who followed an invite came to join a friend, so they get the lobby.
    const newcomer = firstVisit() && !query.has('room');
    let playing = false;
    let resultShown = false;
    let backdropPending = true;
    const openLobby = () => {
      playing = false;
      backdropPending = true;
      screen.showResult(null);
      screen.setOpen(true);
    };
    const platform = new DemoPlatform();
    const screen = createScreen(game.overlay('lobby'), platform, {
      matchStarting: play,
      back: openLobby,
    });
    screen.setOpen(!newcomer);
    let firstMatch = newcomer ? createFirstSession(platform.me) : null;

    function play(session: MatchSession): void {
      playing = true;
      resultShown = false;
      backdropPending = false;
      screen.showResult(null);
      screen.setOpen(false);
      game.startMatch(session);
    }

    return {
      matchLeft() {
        openLobby();
        return true;
      },
      frame({ match }) {
        if (firstMatch) {
          // Waits for the first frame, when every module is ready for a new match.
          play(firstMatch);
          firstMatch = null;
        } else if (backdropPending || (!playing && match.winner)) {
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
