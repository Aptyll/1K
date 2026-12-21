import type { GameModule } from '@contracts';
import { AudioPlayer } from './player';

const player = new AudioPlayer();

export default {
  id: 'audio',
  services: { audio: () => player },
  start: (game) => player.start(game),
} satisfies GameModule;
