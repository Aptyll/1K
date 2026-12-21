# Controls

Owner: thread "Build standard controls and Escape settings"

Turns the mouse and keyboard into the standard strategy game actions. The scheme is Noah's fixed
decision, so do not simplify, swap or reinvent it. `bindings.test.ts` guards the default keys.

## The scheme

| Input | What it does |
| --- | --- |
| Left click, drag | Select one, or box select. A box takes your units first, then your buildings. |
| Shift + click or drag | Add to the selection, or remove by clicking |
| Double click, Ctrl + click | Select every one of that type on screen |
| Right click | Units: move, or follow and attack the enemy under the cursor. Buildings: set the rally point, or clear it on the building itself |
| Shift + an order | Do it after the current orders |
| A, then left click | Attack-move, or attack only the enemy under the cursor |
| M, S, H | Move, stop, hold position |
| B, then a letter | Build. Left click places it, Shift places more |
| 1 to 0 | Select a control group. Twice jumps to it. Ctrl sets, Shift adds, Alt moves |
| Screen edge, arrows, middle drag | Scroll |
| Wheel, Page Up, Page Down | Zoom |
| Space, Backspace | Jump to the last alert, or to your base. An alert comes when your core is hit, or your units or buildings are attacked out of view |
| F1, F2, Tab | Idle worker, whole army, next type in the selection |
| F5 to F8 | Go to a saved view. Ctrl saves it |
| Alt, [ and ] | Show all, your, or enemy health bars while held |
| Escape | Cancel what is in progress, or else open the menu. F10 always opens it |

The player can change every key except Escape and the mouse buttons.

**Reserved:** a standard key with nothing to do yet, such as P for patrol, keeps its name and does nothing.
Never give it another meaning. `isUsed` tells the menu which these are.

**Where the games differ,** StarCraft 2 decides, then Warcraft 3:

- Attack-move, stop and hold are A, S and H. League holds with J.
- Space jumps to the last alert, as in StarCraft 2, Warcraft 3 and Age of Empires 4. League centres on the champion.
- F1 and F2 are idle worker and army. Dota and League select heroes with them, and Age of Empires 4 opens building panels.
- Escape opens the menu, as in Age of Empires 4 and League. StarCraft 2 and Warcraft 3 only cancel with it and use F10, which also works.
- Delete sells a selected building, as Age of Empires 4 deletes with it. With no building selected it turns the camera, as in StarCraft 2.

Sources, read on 2026-12-21: [StarCraft 2](https://starcraft.fandom.com/wiki/Hotkey) and
[its official guide](https://news.blizzard.com/en-us/article/4552955/game-guide-special-control),
[Warcraft 3](https://classic.battle.net/war3/basics/specialcommands.shtml),
[Age of Empires 4](https://news.xbox.com/en-us/2021/10/22/age-of-empires-iv-hotkeys-revealed/),
[Dota 2](https://www.ludo.guide/guide/dota-2/getting-started-fundamentals/getting-started/hotkeys) and
[League of Legends](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys/Click_to_Move).

## Marks on the ground

Agreed with the art director. Every unit has a thin ring in its side's own shape: broken for robots, leafy for nature.
Shape carries the side, because the colours look alike to some colourblind players. The selection ring goes outside it,
in the player's marker colour, with dark edges that keep it apart from any ground.

## Using it from another module

No other module listens for keys. React to actions through `game.controls`:

```ts
game.controls.on('chat', openChat);
game.controls.onCancel(() => closeMyPanel()); // true if there was something to close
game.controls.selection; // ids of units and buildings
game.controls.onAlert(({ x, z }) => markOnMap(x, z)); // at most every 10 seconds
```

- **Camera** decides where the camera goes. `takeCameraInput()` says what the player asks for.
- **In-match UI** owns the HUD, and reads the selection. A minimap uses `clickGround` and `lookAt`.
- **Rules** decide what a player can do. Controls only sends commands with `game.send`.

## Not possible in a browser tab

A page cannot keep the pointer inside the window, so edge scrolling is only reliable in full screen. A browser
also keeps a few keys, such as Ctrl + W, for itself.
