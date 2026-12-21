# Settings

Owner: thread "Build standard controls and Escape settings"

Supplies the `settings` service, which keeps what the player chose and saves it on their computer, and
the menu that Escape opens. The match pauses while the menu is open if you play
alone against the computer, and goes on if other people play. A button elsewhere opens it with
`game.controls.trigger('menu')`.

- `store.ts` loads, repairs and saves. `page.ts` puts the CSS settings on the page.
- `sections.ts` lists the rows of each page, and `keys-page.ts` is where the player changes keys.
- `menu.ts` is the panel around them, with Resume, Surrender and Leave match.

Read a setting where you use it, as `game.settings.current.audio.effects`, or call
`game.settings.subscribe` to hear about changes. Some are also on the page for CSS: see
`src/contracts/settings.ts`.

To add a setting, put it in `src/contracts/settings.ts`, give it a default and allowed values in
`store.ts`, and add its row to the menu. Only add one that already does something in the game.
