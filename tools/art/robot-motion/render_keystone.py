"""Renders Keystone's motion to numbered frames.

python render_keystone.py attack out/attack --model piece.blend --view close
python render_keystone.py squad out/squad --model piece.blend --size 1280x540
"""
import argparse
import os

import bpy

import keystone as k
import keystone_rig
import motion as m
import rig
import stage

VIEWS = {
    "close": ((0.55, -0.1, 1.2), 10.2, 24, 18, 27),
    "side": ((0.3, 0, 1.2), 10, 0, 8, 26),
    # The shared scene's angle and lens feel, moved closer.
    "game": ((0.6, 1.0, 0.8), 29, 0, 48, 30),
}
CONTACT = k.CLIPS["attack"][2]["contact"]
PERIOD = k.CLIPS["attack"][0]
PAD = 1.25


def reach(J):
    """Front of the fist at contact, and its sideways offset."""
    R, P = k.solve(k.sample("attack", CONTACT), J)["hand.R"]
    return P + R @ [0.0, 0.0, -0.50]


def solo(clip, model):
    r = keystone_rig.Keystone(model)
    pad = None
    if clip == "attack":
        p = reach(r.J)
        pad = rig.Target(p[0] + 0.17 * PAD, p[1], scale=PAD)

    def at(t):
        x = k.SPEED * t if clip == "march" else 0.0
        r.pose(k.sample(clip, t), x)
        if pad:
            pad.hit((t - CONTACT) % PERIOD)
        return x
    return at, k.CLIPS[clip][0]


def squad(model):
    """Three march in, plant, and strike in turn."""
    lead = keystone_rig.Keystone(model)
    tip = reach(lead.J)
    mats = rig.materials()
    crew = []
    for i, y in enumerate((3.6, 0.2, -3.2)):
        r = lead if i == 0 else keystone_rig.Keystone(like=lead)
        home = [2.6, 1.8, 2.3][i]
        stop = (2 + 0.17) * k.PERIOD + [0.0, 0.24, 0.45][i]
        crew.append((r, y, home, stop, [0.30, 0.12, 0.42][i],
                     rig.Target(home + tip[0] + 0.17 * PAD, y + tip[1], mats, PAD)))
    fade = 0.26

    def at(t):
        for r, y, home, stop, wait, pad in crew:
            phase = 0.17 * k.PERIOD - stop
            if t < stop:
                r.pose(k.sample("march", t + phase), home - k.SPEED * (stop - t + fade / 2), y)
                continue
            s = t - stop
            ch = k.sample("attack", s - fade - wait if s > fade + wait else 0.0)
            x = home
            if s < fade:
                u = s / fade
                x = home - k.SPEED * fade / 2 * (1 - u) ** 2
                ch = m.blend(k.sample("march", t + phase), ch, u * u * (3 - 2 * u))
            r.pose(ch, x, y)
            since = s - fade - wait - CONTACT
            pad.hit(since % PERIOD if since >= 0 else None)
        return 0.0
    return at, 6.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip", choices=[*k.CLIPS, "squad"])
    ap.add_argument("out")
    ap.add_argument("--model", required=True)
    ap.add_argument("--view", choices=VIEWS)
    ap.add_argument("--size", default="960x720")
    ap.add_argument("--samples", type=int, default=8)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--end", type=int)
    ap.add_argument("--crop", help="x0,x1,y0,y1 as shares of the frame; the rest is left empty")
    ap.add_argument("--every", type=int, default=1)
    a = ap.parse_args()
    w, h = map(int, a.size.split("x"))
    sc = stage.reset(w, h, a.samples)
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = 0
    stage.ground(pitch=k.SPEED * k.PERIOD)
    at, length = squad(a.model) if a.clip == "squad" else solo(a.clip, a.model)
    cam = stage.camera(*VIEWS[a.view or ("game" if a.clip == "squad" else "close")])
    cam_x = cam.location.x
    if a.crop:
        r = sc.render
        r.use_border = True
        r.use_crop_to_border = False
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = map(float, a.crop.split(","))
    os.makedirs(a.out, exist_ok=True)
    for f in range(a.start, a.end or round(length * a.fps), a.every):
        cam.location.x = cam_x + at(f / a.fps)
        sc.render.filepath = os.path.join(a.out, f"{f:04d}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
