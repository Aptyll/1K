import type { GameModule, MatchSession } from '@contracts';
import { DemoPlatform } from './demo-platform';
import { OnlinePlatform } from './online-platform';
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
    let menuChecked = false;
    const openLobby = () => {
      playing = false;
      backdropPending = true;
      screen.showResult(null);
      setOpen(true);
    };
    /** Keys belong to the lobby while it is open. Escape still opens the settings. */
    let resumeControls: (() => void) | null = null;
    const setOpen = (open: boolean) => {
      screen.setOpen(open);
      resumeControls?.();
      resumeControls = open ? game.controls.suspend() : null;
    };
    // Without a server address, friends are made up so that the lobby can still be tried.
    const server = import.meta.env.VITE_SERVER as string | undefined;
    const platform = server ? new OnlinePlatform(server) : new DemoPlatform();
    const screen = createScreen(game.overlay('lobby'), platform, {
      matchStarting: play,
      back: openLobby,
      settings: () => game.controls.trigger('menu'),
    });
    game.controls.onCancel(screen.cancel);
    setOpen(!newcomer);
    let firstMatch = newcomer ? createFirstSession(platform.me) : null;

    function play(session: MatchSession): void {
      playing = true;
      resultShown = false;
      backdropPending = false;
      screen.showResult(null);
      setOpen(false);
      // Without an Escape menu, this button is the only way out of a match.
      screen.showLobbyButton(firstMatch !== null || !game.controls.isUsed('menu'));
      game.startMatch(session);
    }

    return {
      matchLeft() {
        openLobby();
        return true;
      },
      frame({ match }) {
        if (!menuChecked) {
          // By the first frame every module has started, the one with the menu too.
          menuChecked = true;
          screen.showSettingsButton(game.controls.isUsed('menu'));
        }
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
