# Materials

Owner: thread "Create stylized game shaders"

Supplies the `materials` service: the shader code for the looks of our art style. The renderer owns everything else, such as
textures, shadows, blending and tone mapping.

## Using a look

Name the Blender material after the look. The name survives the export, and the game does the rest. Any other name gets the
standard look. `tools/art/materials.py` makes ready ones in the art guide's colours:

    from materials import look
    shell.data.materials.append(look("pearl-shell"))
    panel.data.materials.append(look("painted-metal", "#D9601F"))

| Name | Use it for |
| --- | --- |
| `pearl-shell` | Robot shells |
| `dark-frame` | Joints, frames, feet |
| `copper-trim` | Thin metal trim |
| `painted-metal` | Orange panels and plain buildings |
| `heart-glow` | The one warm heart of a robot or base. It also lights the shells around it, so use it for nothing else |
| `lamp-glow` | Any other solid light, in any colour: violet nodes and blades, amber eyes, flames. Orange gets a gold middle, other colours a pale one |
| `light-shield` | A see-through sheet of light. It throws no shadow and costs one draw for each copy, so keep it for a few units, not a crowd |
| `creature-bark` | Horns, legs and backs of creatures. Three flat tones by direction: the game lightens the top, so keep the colour at `#4A2A3C`. No pattern: model a few long grooves on big limbs |
| `bark` | Trees, roots and other scenery. The same tones, but it keeps the model's own colour on top and has no edge light |
| `leaf` | Leaves and petals of a creature |
| `foliage` | Leaves of trees and undergrowth. No edge light, so it stays behind the units |
| `blossom-glow` | Glowing blossom |
| `ground-paved`, `ground-moss` | The road and yards of each side |

- **Colour** comes from the model: Base Color, times the colour attribute if there is one, times the texture. Use a colour
  attribute for changes within a part, such as a pale leaf tip: `look("leaf", "#FFFFFF", painted=True)`.
- **Roughness, metal and glow** in Blender are only a preview. The look decides them in the game.
- Patterns follow the model's own position, so no look needs a UV map. They fade out before they get too small to see.
- **A part drawn as its own model**, such as a shield that breaks off, does not know the heart of its neighbour. Add an
  empty named `heart-marker` at the heart's centre, with its scale set to the heart's radius in metres.
- **Blender only comes close.** The pearl colours, light steps, heart light and movement show only in the game.
  Judge a model there.

`?view=gallery&only=materials-study` shows every look. `tools/art/materials-study.py` builds it.

## The style

Drawn, not measured. Halfway to realistic is what makes a surface look cheap, so `shading.wgsl` commits:

- light and shadow meet at a clear border, with a richer band of the surface's own colour along it;
- the lit side turns warm and the shadow side turns cool, but each keeps its brightness;
- the edge light has a designed width instead of fading out, and shows only in light presets that have a rim light;
- a heart is three clear steps: pale core, golden body, red-orange edge.

The road has none of this. It fills the screen, so it is the calmest look and the cheapest.

## Adding or changing a look

1. Add the name at the end of `src/contracts/material-names.json`.
2. Write its function in `looks.wgsl` and add it to `shadeMaterial`. Most looks only fill in a `Look`, and `respond()` lights it.
3. Add its preview to `DEFAULTS` in `tools/art/materials.py`.
4. Look at it from the game camera first, then close up.

Up to 300 units are on screen on an ordinary laptop. One call to `noise()` per look is the most to aim for.
