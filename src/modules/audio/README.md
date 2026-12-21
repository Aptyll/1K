# Audio

Owner: thread "Own the game's sound"

Everything the player hears. It reads the match and never changes it. Supplies the `audio` service.

**Every sound is our own.** All of them are made in code when the page opens, from tones and filtered
noise. There are no recordings, samples or packages, so there is nothing to download or license. If
that ever changes, write each file's source and licence here.

| File | What it holds |
| --- | --- |
| `sounds.ts` | Every sound, with its loudness, limits and priority. Start here. |
| `score.ts` | The music: chords, tunes and instruments. |
| `battle.ts` | Which sound a match event makes, where it is heard, and how fierce the fight is. |
| `voices.ts` | What a big fight gets to play. |
| `conductor.ts` | Keeps the music in time with the match. |
| `mixer.ts` | Volumes, echo, limiter. |
| `synth.ts`, `library.ts` | Make the samples, in short slices while the page has time. |
| `player.ts` | Ties it together, and handles the browser's rules on sound. |

## How it should sound

- **Robots** are glass and tight metal: pitched, bright, and quick to stop.
- **Nature** is wood, breath and leaves: soft at the start, and slow to fade.
- **Must be heard over everything:** a shield breaking (yours and theirs differ), your core under attack,
  a strip won or lost, and an enemy giant arriving. The rest turns down for the big ones.
- **The wave** is a drum to play along to, not an alarm. The music is four bars to a wave, so each wave
  leaves on a first beat. Instruments join as the fight grows, and the side with more land plays the tune.
- Anything with a clear pitch is in D minor, so that it fits the music.

## Using it

- **Buttons and sliders** in any overlay already click by themselves.
- For anything else on the interface, call `game.audio.play('ui-refused')`. The names are in `src/contracts/services.ts`.
- **Attacks out of view** come from `controls.onAlert`, and are heard from their side of the screen.
- **Selecting, ordering and refused orders** come from `controls.onFeedback`.
- **Battles** need no call. A new match event gets its sound in `battle.ts`. Please ask here.
- Browsers allow sound only after a click or key press, so nothing plays before that.
- The browser stops the match in a hidden tab, and the music stops with it.

Next: adjust the sounds to what people hear when they play.
