# Controls and settings

Owner: thread "Build standard controls and Escape settings"

Turns mouse and keyboard input into the standard strategy game actions, and owns the Escape menu with
its settings, including key bindings. The control rule in CONTRIBUTING.md is fixed.

Where it meets other modules:

- **Camera** decides where the camera goes. Controls decides which keys and mouse moves ask for it.
- **In-match UI** owns the HUD. Controls owns the Escape menu, in `game.overlay('controls')`.
- **Rules** decide what a player can do. Controls only sends commands with `game.send`.

The interface for actions and settings does not exist yet. The owner adds it to `src/contracts/` in a
first, small pull request, so that the camera and UI modules can move onto it early.
