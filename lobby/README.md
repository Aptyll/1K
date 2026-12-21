# Lobby

A playable foundation for the multiplayer lobby: seats, modes, ready checks, room codes,
invites, a friends list and chat, in front of a 3D scene.

Everything social is simulated. No network code or Steam connection exists yet, and there
is no battle behind the Start button.

    npm start    # then open http://localhost:5173
    npm test     # checks the lobby rules

Try the code `FERN42` to join a made-up friend's lobby.

## Files

| File | Job |
| --- | --- |
| `js/rules.js` | Who can sit, move, ready up, start or remove. Pure functions, tested. |
| `js/demo-platform.js` | Pretend Steam. The only file to replace when connecting the real one. |
| `js/app.js` | Draws the screen and passes clicks to the platform. |
| `js/stage.js` | The 3D scene. `makeMachine` and `makeNature` are placeholder figures. |
| `vendor/` | three.js 0.160.0 (MIT) |

## Connecting Steam

Write a `SteamPlatform` with the same methods and events as `DemoPlatform`. This is a plan
from Valve's documentation, not tested code.

| Lobby feature | Steam call |
| --- | --- |
| Friends list, online state | `GetFriendCount`, `GetFriendByIndex`, `GetFriendPersonaState` |
| "In a match", "2v2 lobby" | Rich presence, set by each player's game |
| Create, join, leave | `CreateLobby`, `JoinLobby`, `LeaveLobby` |
| Invite button | `InviteUserToLobby` |
| Accepting an invite, game open | `GameLobbyJoinRequested_t` callback |
| Accepting an invite, game closed | Game launches with `+connect_lobby <id>` |
| Room code | Store the code with `SetLobbyData`, find it with `AddRequestLobbyListStringFilter` and `RequestLobbyList` |
| Mode, access | `SetLobbyData` (owner only) |
| Ready, wanted seat | `SetLobbyMemberData`; the owner decides who gets a contested seat |
| Chat | `SendLobbyChatMsg` |
| Add friend | `ActivateGameOverlayToUser("friendadd", id)`; Steam asks the player to confirm |
| Recent players | `SetPlayedWith` when a match starts |

Things to know:

- Lobby search only returns Public and Invisible lobbies. For codes to work, make "Friends can
  join" and "Invite only" lobbies Invisible, show joinable ones to friends through rich
  presence, and keep them out of any public lobby browser.
- The documentation we read shows no call to kick a member. "Remove" has to be a message that the
  removed player's game obeys, and other players must ignore them until they leave.
- A Steam lobby only gathers people. The match needs its own networking.
- The `steamworks.js` type definitions have no friends list. `steamworks-ffi-node` has friends, lobbies,
  rich presence and overlay calls, for Node or Electron. Neither has been tried here.
- The fonts load from Google. Bundle them before shipping so the lobby looks right offline.

Docs: [lobbies](https://partner.steamgames.com/doc/features/multiplayer/matchmaking),
[friends](https://partner.steamgames.com/doc/api/isteamfriends),
[matchmaking](https://partner.steamgames.com/doc/api/ISteamMatchmaking).
