"""The colours of the land, from "The world" in docs/art/GUIDE.md. Ask "Design lighting presets" before moving one."""


def linear(hex_color):
    channels = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


PALETTE = {
    name: linear(value)
    for name, value in dict(
        meadow="586539", meadow_light="606d3d",
        crown_under="6b5d2c", crown_side="776830", crown_top="837337",
        trunk_dark="43362e", trunk_light="54443a",
        shrub_under="3c4a2d", shrub_side="4d5a30", shrub_top="586234",
        rock_dark="5c564f", rock_light="6e675e",
    ).items()
}  # fmt: skip
