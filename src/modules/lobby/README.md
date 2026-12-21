# Lobby and friends

Owner: thread "Design multiplayer lobby and friends"

Pick a mode, bring friends, start. It opens over a match the computer plays against itself. Play is instant:
a guest gets a name straight away, there is no account, and the computer takes every empty seat.

A newcomer skips the lobby and lands in 1v1 against an easy computer, with the lobby one click away. That stays
so, also after a reload, until they have finished the match, gone to the lobby, or followed an invite. An invite link always opens the lobby.

**The friends are made up by default**, and in a match the computer plays them. With `VITE_SERVER` set, the lobby
connects real people through [`server/`](../../../server/README.md): invite links, chat, ready checks and matches.

- `src/contracts/lobby.ts`: who may sit, ready up, start or remove. It is shared with the server.
- `platform.ts`: what the screen needs from the outside. Going online means writing one more of these.
- `demo-platform.ts`: the pretend version. The code `FERN42`, or `?room=FERN42`, joins a made-up friend.
- `online-platform.ts`, `remote-channel.ts`: the real version. Without a connection it still offers matches against the computer.
- `session.ts`: turns the seats into a match.
- `profile.ts`: the guest's name, saved in the browser.
- `screen.*`: what is drawn.

In a match, Leave match in the Escape menu comes back here. The Lobby button shows only in a newcomer's first match,
or when there is no such menu. Settings opens the same menu from the lobby.

The host picks Easy, Normal or Hard for every seat the computer may play. It starts on Easy, and
after that on the last choice in this browser. `game.playAgain('normal')` counts as a choice too. Made-up friends play at that level too.

`?seed=5` and `?demo=60` skip the lobby and open that match, for tests and screenshots.

For other modules: the lobby's layer has z-index 10, so a menu that must open over it needs more. It hides
the `ui` layer while it is open.

## How inviting and friends should work

Inviting works like this with the server. Friends are still to be built.

- **Invite:** `?room=CODE` opens the game inside that lobby. No sign-up on the way.
- **Guest:** the browser keeps a random secret that proves who the player is, and the server gives them
  a public friend code.
- **Friends:** added from Recent, or with a friend code, and kept by the server under that secret.
- **The catch:** clearing the browser loses the friends list. An optional way to carry it to another
  device can come later. It must never stand between a new player and a match.

## What the server costs

Not decided: it needs a Cloudflare account, so it is up to Noah. The [free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/)
allows 13,000 GB-seconds a day, which is about 28 hours of running rooms, or roughly 110 matches of 15 minutes.
After that calls may fail. The paid plan starts at $5 a month.

Colours and font come from the `--hud-*` variables that the `ui` module sets.
