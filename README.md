# 1K

A free-to-play desktop tug of war auto-battler. Near-future robots come from the left, wild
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

## Desktop and Steam

The plan is to wrap the web build in Electron. That is an assumption that nobody has tested yet:

- **Windows** is the safest target, because Chromium's WebGPU is established there.
- **Steam overlay:** it hooks into the program that draws the game, and Electron draws in a separate
  process. Developers report it working on Windows with Electron's `in-process-gpu` switch and
  Steam started before the window opens, with mixed results elsewhere. Friend invites may
  depend on it, so test this first.
- **Steam Deck and Linux:** Chromium is still rolling WebGPU out there, one GPU maker at a time.
  Running the Windows build through Proton is the likely route.
- **Avoid wrappers built on the system's web view**, such as Tauri. The overlay does not show
  correctly over WebView2.
