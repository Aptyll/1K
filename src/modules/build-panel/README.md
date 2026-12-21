# Building panel

Owner: thread "Design building and shop panel"

Where players buy, place, upgrade and sell buildings, and see what they have selected.

| Where | What |
| --- | --- |
| Bottom centre | One card per building: price, key and a tooltip. Hints on the first building, placing and orders show until the player owns three buildings. |
| Bottom right | The selection, with its orders or its upgrade and sell buttons |
| On the field | While placing: free plots (a closed frame is protected by the core, open corners can be destroyed), what each one gives, and why a plot is refused. For a selected building: its links and gathering point. |

- **`view.ts`** decides what to say, from the rules' `buildOptions` and `previewBuild`. No price or number is written here.
- **Buttons do what the keys do**, through `controls.trigger`. This module listens for no keys, and its buttons never
  take the keyboard focus.
- **`icons.ts`** holds a silhouette per role and side. They stand in for pictures of the finished units.
- The look comes from the `--hud-*` variables in `src/modules/ui/hud.css`.
