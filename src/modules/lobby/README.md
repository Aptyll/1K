# Lobby and friends

Owner: thread "Design multiplayer lobby and friends"

Pick a mode, bring friends, start. It opens over a match the computer plays against itself. Play is instant:
a guest gets a name straight away, there is no account, and the computer takes every empty seat.

The first visit skips the lobby and drops the newcomer into 1v1 against the computer, with the lobby one
click away. An invite link always opens the lobby.

**Everything between players is simulated.** The friends are made up, invite links do not reach real
people, and in a match the computer plays them.

- `src/contracts/lobby.ts`: who may sit, ready up, start or remove. It is shared with the server.
- `platform.ts`: what the screen needs from the outside. Going online means writing one more of these.
- `demo-platform.ts`: the pretend version. The code `FERN42`, or `?room=FERN42`, joins a made-up friend.
- `session.ts`: turns the seats into a match.
- `profile.ts`: the guest's name, saved in the browser.
- `screen.*`: what is drawn.

`?seed=5` and `?demo=60` skip the lobby and open that match, for tests and screenshots.

For other modules: the lobby's layer has z-index 10, so a menu that must open over it needs more. It hides
the `ui` layer while it is open.

## How inviting and friends should work online

- **Invite:** `?room=CODE` opens the game inside that lobby. No sign-up on the way.
- **Guest:** the browser keeps a random secret that proves who the player is, and the server gives them
  a public friend code.
- **Friends:** added from Recent, or with a friend code, and kept by the server under that secret.
- **The catch:** clearing the browser loses the friends list. An optional way to carry it to another
  device can come later. It must never stand between a new player and a match.

## Server proposal, not decided

A web page cannot find other players by itself, so real lobbies need a small server. One room per lobby
would hold the seats and chat, then pass commands around during the match. The rules run on every
player's machine, so the server only has to put commands in order of arrival: it closes each tick, numbers
it, and sends everyone the same list. When somebody drops, it hands their seat to the computer (agreed with
the design lead). That fits `CommandChannel` as it is.

Cloudflare Durable Objects suit this. The [free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/)
allows 13,000 GB-seconds a day, which is about 28 hours of running
rooms, or roughly 110 matches of 15 minutes. After that calls may fail, and the paid plan starts at $5 a month. It needs an account, so Noah decides.

Colours and font come from the `--hud-*` variables that the `ui` module sets.
