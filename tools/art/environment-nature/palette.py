"""Restyle the whole kit from here: colours are linear RGB, materials are (roughness, coat)."""
def h(s):
    c = [int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)
PAL = {k: h(v) for k, v in dict(
    bark_dark="2a1a24", bark_light="5c3d4c", bark_tip="9a6675", belly="d9aba6",
    leaf_dark="1b3a2b", leaf_light="456641", leaf_rib="93ad68",
    frond_dark="1c3f2b", frond_light="72894a",
    moss_dark="2a3829", moss_light="556542",
    ground="34462f", ground_hi="52663b", grass_tip="6a7d40",
    stone_dark="3b393f", stone_light="827f7a",
    flag_dark="3a4438", flag_light="4b5546",).items()}
MATS = dict(bark=(.66, 0), leaf=(.52, .08), stone=(.62, .1), moss=(.85, 0))
