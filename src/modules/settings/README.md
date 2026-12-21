# Settings

Owner: thread "Build standard controls and Escape settings"

Supplies the `settings` service, which keeps what the player chose and saves it on their computer, and
the menu that Escape opens. The match never pauses while the menu is open.

Read a setting where you use it, as `game.settings.current.audio.effects`, or call
`game.settings.subscribe` to hear about changes. Some are also on the page for CSS: see
`src/contracts/settings.ts`.

To add a setting, put it in `src/contracts/settings.ts`, give it a default and allowed values in
`store.ts`, and add its row to the menu. Only add one that already does something in the game.
