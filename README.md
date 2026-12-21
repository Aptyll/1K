# 1K

A free tug of war auto-battler that you click and play in the browser, on a computer. Near-future robots come from the left, wild
magical nature from the right, and they meet on one lane seen from a wide, top-down angle.

Everything here is placeholder content on a small custom WebGPU renderer, with no game engine.

    npm install
    npm run dev      # play it, in a current Chrome or Edge
    npm run check    # everything the pull request check runs

Move the camera with the left and right arrows, zoom with the wheel, and use the button to build.
Open `?view=gallery` to look at every model, or `?view=gallery&only=robot-scout` for one.

**Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing anything.**

## How it fits together

| Folder | Job |
| --- | --- |
| `src/contracts/` | The interfaces between modules, and the world conventions. |
| `src/app/` | Finds the modules, runs the match and calls each module once per frame. |
| `src/modules/<id>/` | One area of the game each. Its README names the owner. |
| `tools/` | Checks, screenshots and Blender export. |

Each frame, the app steps the rules at a fixed 20 ticks a second, hands every module the match
and what just happened, and then asks the renderer to draw whatever the modules put in the scene.
The rules never see the visuals, and the visuals only read the match.

## Browsers

The game runs in the browser on a computer, from one click, with nothing to install.

It needs WebGPU, and shows a clear message where that is missing. By caniuse's figures of December 2026,
about 82% of desktop browsing has full support. Safari 26 and later, and Firefox on Windows and Apple
silicon, are listed as partial, and nobody has tested the game there yet. Firefox on Linux, older Safari
and Chrome on many Linux machines cannot run it.

There is no WebGL version, because a second renderer would double the graphics work. Look at this again
before a wide launch, with real numbers on how many visitors see the message.
