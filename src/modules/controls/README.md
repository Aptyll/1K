# Controls

Owner: thread "Build standard controls and Escape settings"

Turns mouse and keyboard input into the standard strategy game actions, with key bindings and
selection. The control rule in CONTRIBUTING.md is fixed. The same owner adds `src/modules/settings/` for
saved settings and the Escape menu.

Where it meets other modules:

- **Camera** decides where the camera goes. Controls reports what the player asks for.
- **In-match UI** owns the HUD, and reads the selection from controls.
- **Rules** decide what a player can do. Controls only sends commands with `game.send`.
