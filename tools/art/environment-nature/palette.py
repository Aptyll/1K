"""Restyle the whole kit from here: colours are linear RGB, materials are (roughness, coat)."""
def h(s):
    c = [int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)
PAL = {k: h(v) for k, v in dict(
    bark_dark="2a1a24", bark_light="5c3d4c", bark_tip="9a6675", belly="d9aba6",
    leaf_cool="1d4142", leaf_mid="3a6a3e", leaf_warm="5f8540", leaf_tip="9cab58", leaf_under="1b3540",
    frond_dark="1c3f2b", frond_light="72894a",
    moss_dark="2a3829", moss_light="556542",
    crown_dark="6b5d2c", crown_mid="70622e", crown_light="776830", crown_tip="837337", trunk_dark="3d302d", trunk_light="65514a",
    shrub_dark="2f3f30", shrub_mid="4d5a30", shrub_light="626e3a", shrub_tip="727c46",
    ground="33493a", ground_hi="42603c", ground_edge="5f7a49", ground_low="284239", deep="16303a",
    stone_dark="3b393f", stone_light="827f7a",
    flag_gap="2c262d", flag_dark="41393d", flag_light="54494a", flag_edge="6c5e59",).items()}
MATS = {"bark": (.66, 0), "foliage": (.52, .08), "stone": (.62, .1), "ground-moss": (.85, 0)}
