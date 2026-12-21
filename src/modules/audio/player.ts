import type { Audio, ControlFeedback, Game, InterfaceSound, ModuleInstance, Side } from '@contracts';
import { LAND, TICKS_PER_SECOND } from '@contracts';
import { Heat, cuesFor, hear, warningAt } from './battle';
import type { Cue } from './battle';
import { Conductor } from './conductor';
import { Library } from './library';
import { Mixer } from './mixer';
import { SOUNDS } from './sounds';
import type { SoundId } from './sounds';
import { SAMPLE_RATE } from './synth';
import { Voices } from './voices';

/** Everything that exists once the browser lets the page make a sound. */
interface Output {
  context: AudioContext;
  mixer: Mixer;
  conductor: Conductor;
}

/** The match behind the lobby plays quietly. */
const BACKDROP_EFFECTS = 0.45;
/** Units that strike on the same tick are spread over this many seconds, as they would be in life. */
const SPREAD = 0.045;
/** How long the border may jump after a shield breaks. */
const BLAST_SECONDS = 2;
const BLIPS = 'button, [role="button"], [role="tab"], select, input[type="checkbox"], input[type="radio"]';

/** A placed building already has its own sound in the battle. */
const FEEDBACK: Record<ControlFeedback, InterfaceSound | null> = {
  select: 'ui-select',
  order: 'ui-order',
  attack: 'ui-attack-order',
  refused: 'ui-refused',
  place: null,
};

export class AudioPlayer implements Audio {
  private readonly library = new Library();
  private readonly voices = new Voices();
  private heat = new Heat();
  /** In ticks. */
  private shieldBrokeAt = -Infinity;
  private output: Output | null = null;
  private game: Game | null = null;

  play(sound: InterfaceSound): void {
    this.sound(sound, 'interface');
  }

  start(game: Game): ModuleInstance {
    this.game = game;
    void this.library.makeAll();

    // Browsers allow sound only from inside a click or key press, and may take it away again.
    for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) {
      addEventListener(type, () => this.wake(), { capture: true, passive: true });
    }
    // The first click may have come while the page was still loading.
    if (navigator.userActivation?.hasBeenActive) this.wake();
    document.addEventListener('visibilitychange', () => this.followTab());
    game.settings.subscribe(() => {
      this.followVolumes();
      this.followTab();
    });

    game.controls.onFeedback((feedback) => {
      const sound = FEEDBACK[feedback];
      if (sound) this.play(sound);
    });
    game.controls.onAlert((at) => {
      const warning = warningAt(at, this.ownSide());
      // Only the direction counts. A distant fight must not make its own warning faint.
      if (warning) this.sound(warning.sound, warning.side, { pan: this.heardAt(at).pan });
    });
    // One place for every module's buttons, so that none of them has to ask.
    document.addEventListener('click', ({ target }) => {
      if (target instanceof Element && target.closest(BLIPS)) this.play('ui-click');
    }, { capture: true });
    // Lets the player hear the volume they picked.
    document.addEventListener('change', ({ target }) => {
      if (target instanceof HTMLInputElement && target.type === 'range') this.play('ui-tick');
    }, { capture: true });

    return {
      matchStarted: () => {
        this.voices.stopAll();
        this.output?.conductor.reset();
        this.heat = new Heat();
        this.shieldBrokeAt = -Infinity;
        this.followVolumes();
      },
      frame: ({ dt, match, events }) => {
        this.heat.update(events, dt);
        if (this.output?.context.state !== 'running') return;
        const { conductor } = this.output;
        // At zero volume there is nothing to hear, so spare the work.
        const { master, music } = game.settings.current.audio;
        if (master * music > 0) {
          conductor.update(match, { heat: this.heat.value, robotShare: match.land.border / LAND.strips });
        }
        const own = this.ownSide();
        // The blast of a shield also moves the border, and the last shield ends the match. Each is
        // one moment, so it gets one sound.
        const won = events.some(({ type }) => type === 'match-won');
        if (events.some(({ type }) => type === 'shield-broken')) this.shieldBrokeAt = match.tick;
        const inBlast = match.tick - this.shieldBrokeAt < BLAST_SECONDS * TICKS_PER_SECOND;
        for (const event of events) {
          if (won && event.type === 'shield-broken') continue;
          if ((won || inBlast) && event.type === 'strip-taken') continue;
          for (const cue of cuesFor(event, own)) this.cue(cue);
        }
        if (events.some(({ type }) => type === 'beat') && !this.isBackdrop()) {
          const earned = match.players.find(({ id }) => id === game.session.localPlayerId)?.income ?? 0;
          if (earned > 0) this.sound('income', 'own', { delay: 0.2 });
        }
      },
    };
  }

  private wake(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.output) {
      const context = new AudioContext({ latencyHint: 'interactive' });
      const mixer = new Mixer(context);
      this.output = { context, mixer, conductor: new Conductor(mixer, (name, note) => this.library.get(name, note)) };
      this.followVolumes();
    }
    this.followTab();
  }

  private followTab(): void {
    const { context } = this.output ?? {};
    if (!context) return;
    const silent = document.hidden && this.game!.settings.current.audio.muteInBackground;
    // Refused outside a click, for example. The next click tries again.
    if (silent) context.suspend().catch(() => {});
    else if (context.state !== 'running') context.resume().catch(() => {});
  }

  private followVolumes(): void {
    this.output?.mixer.setVolumes(this.game!.settings.current.audio, this.isBackdrop() ? BACKDROP_EFFECTS : 1);
  }

  private localPlayer() {
    const { setup, localPlayerId } = this.game!.session;
    return setup.players.find(({ id }) => id === localPlayerId);
  }

  private ownSide(): Side {
    return this.localPlayer()?.side ?? 'robots';
  }

  /** Nobody plays the match behind the lobby, so it warns about nothing. */
  private isBackdrop(): boolean {
    return this.localPlayer()?.control !== 'human';
  }

  private heardAt(at: { x: number; z: number }) {
    return hear(this.game!.controls.view, at, innerWidth / innerHeight);
  }

  private cue({ sound, side, at, gain = 1, delay = 0 }: Cue): void {
    if (!at) {
      if (!this.isBackdrop()) this.sound(sound, side, { gain, delay });
      return;
    }
    const heard = this.heardAt(at);
    this.sound(sound, side, { gain: gain * heard.gain, pan: heard.pan, delay: delay + Math.random() * SPREAD });
  }

  private sound(id: SoundId, side: string, { gain = 1, pan = 0, delay = 0 } = {}): void {
    if (this.output?.context.state !== 'running') return;
    const { mixer, conductor } = this.output;
    const def = SOUNDS[id];
    const samples = this.library.get(id, Math.floor(Math.random() * def.takes)) ?? this.library.get(id, 0);
    if (!samples) return;
    const request = { id, side, length: samples.length / SAMPLE_RATE + delay };
    const { now } = mixer;
    const room = this.voices.request(request, def, now);
    if (room === null) return;
    // The wave's drum and the music's first beat are one sound, so they must not be a hair apart.
    const at = id === 'wave' ? conductor.firstBeatNear(now) : now + delay;
    // Sounds with one take carry a tune, so they keep their pitch.
    const rate = def.takes === 1 ? 1 : 0.96 + Math.random() * 0.08;
    const stop = mixer.play(samples, { bus: def.bus, level: def.level, gain: gain * room, pan, echo: def.echo, rate, at, steady: def.priority > 2 });
    this.voices.started(request, def, now, stop);
    if (def.ducks) mixer.duck();
  }
}
