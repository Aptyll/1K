# Online server

Owner: thread "Design multiplayer lobby and friends"
Next: friends lists that are kept on the server
Blocked: going live needs a Cloudflare account, which is Noah's decision

One room per lobby. A room decides who sits where, passes chat on, and puts everybody's commands in one
order. The match itself runs on each player's machine, from the same seed and the same commands.

It is written for Cloudflare Durable Objects, and so far has only run on a developer's machine.

    cd server && npm install && npm run dev
    VITE_SERVER=ws://localhost:8787 npm run dev        # in the root folder, in a second terminal

Then open the invite link in another browser, or in a private window. Two tabs of one browser are the same player.

- `src/room.ts`: the lobby and match, with no network code. Tested with `npm test` in the root folder.
- `src/check.ts`: rebuilds every message field by field, and puts in the sender's own player id.
- `src/worker.ts`: connects a room to WebSockets, saves it, and limits message size, rate and connections.
- The messages are in `src/contracts/online.ts`, and the lobby rules in `src/contracts/lobby.ts`.

It may import from `@contracts` only. **A new kind of command has to be added to `src/check.ts` as well**, or the
server drops it.

## How a match runs

- Ten times a second the server closes the ticks that are due and sends everyone the commands for them.
  A machine plays a tick only once it is closed, so a command shows after roughly a fifth of a second.
- Somebody who drops out has 15 seconds to come back to their seat. During a match they get every command
  so far, and catch up from the seed. The computer plays for them while they are gone.
- Every 5 seconds each machine sends a checksum. If two differ, the players are told, because it is a bug.
- If the last player in a match drops out, the match ends.
- A match is stopped after 90 minutes. Updating the server also ends the matches on it. Either way the players are
  told, and are back in their lobby.

## Still missing

- **Friends:** they need a place that remembers players. The lobby hides the list when it is online.
- **"Open to anyone":** nothing lists open lobbies yet, so it works like "Friends can join".
- **Before going live:** put the page's address in `ALLOWED_ORIGINS`, and limit how many rooms one address can open.
- **Also before going live:** a connection that never says hello keeps one of a room's 12 places for ever. Close it after a few seconds.
