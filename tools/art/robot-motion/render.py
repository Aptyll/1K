"""Renders review clips to numbered frames.

python render.py attack out/attack --view close --size 960x720 --samples 32
python render.py skirmish out/skirmish --size 1280x540
"""
import argparse
import os

import bpy

import motion
import rig
import stage

VIEWS = {
    # target, distance, yaw, pitch, field of view
    "close": ((0.35, -0.10, 0.95), 7.8, 24, 17, 27),
    "side": ((0.45, 0.0, 0.98), 8.4, 0, 6, 26),
    "front": ((0.0, 0.0, 1.0), 7.4, 68, 14, 27),
    "game": ((-0.5, -0.3, 0.6), 27.0, 0, 42, 30),
}
CONTACT = motion.CLIPS["attack"][2]["contact"]


def reach():
    """How far ahead of the unit the ram face is at contact."""
    R, P = motion.world(motion.solve(motion.sample("attack", CONTACT)))["ram_r"]
    return float((P + R @ [0.31, 0, 0])[0])


def solo(clip, target):
    robot = rig.Robot()
    pad = rig.Target(reach() + 0.05, -0.62) if target else None

    def at(t):
        x = motion.MARCH_SPEED * t if clip == "march" else 0.0
        robot.pose(motion.sample(clip, t), x)
        if pad:
            period = motion.CLIPS["attack"][0]
            pad.hit((t - CONTACT) % period)  # already ringing, so the clip loops
        return x
    return at, motion.CLIPS[clip][0]


def skirmish():
    """Six robots march in; the front three stop and strike."""
    lead = rig.Robot()
    crew = []
    fade = 0.22
    for row, y in enumerate([2.7, 0.0, -2.7, 2.4, -0.3, -3.0]):
        r = lead if row == 0 else rig.Robot(like=lead)
        front = row < 3
        # Stop as the left foot plants ahead, which is nearly the ready stance.
        stop = (3 + 0.14) * motion.MARCH_PERIOD + [0.0, 0.17, 0.33, 0.10, 0.27, 0.40][row]
        crew.append((r, y, 0.9 if front else -1.9, stop, [0.10, 0.42, 0.25, 0, 0, 0][row], front, row))
    pads = [rig.Target(0.9 + reach() + 0.05, y - 0.62) for _, y, _, _, _, front, _ in crew if front]
    period = motion.CLIPS["attack"][0]

    def at(t):
        for r, y, home, stop, wait, front, k in crew:
            phase0 = 0.14 * motion.MARCH_PERIOD - stop
            if t < stop:
                r.pose(motion.sample("march", t + phase0), home - motion.MARCH_SPEED * (stop - t) - motion.MARCH_SPEED * fade / 2, y)
                continue
            s = t - stop
            begin = fade + wait
            if front and s >= begin:
                ch = motion.sample("attack", s - begin)
            else:
                ch = motion.sample("idle", max(0, s - fade))
            x = home
            if s < fade:  # brakes to a halt while settling into the stance
                u = s / fade
                x = home - motion.MARCH_SPEED * fade / 2 * (1 - u) ** 2
                ch = motion.blend(motion.sample("march", t + phase0), ch, u * u * (3 - 2 * u))
            r.pose(ch, x, y)
            if front:
                since = s - begin - CONTACT
                pads[k].hit(since % period if since >= 0 else None)
        return 0.0
    return at, 7.2


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip", choices=[*motion.CLIPS, "skirmish"])
    ap.add_argument("out")
    ap.add_argument("--view", choices=VIEWS)
    ap.add_argument("--size", default="960x720")
    ap.add_argument("--samples", type=int, default=24)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--start", type=float, default=0)
    ap.add_argument("--end", type=float)
    ap.add_argument("--every", type=int, default=1)
    ap.add_argument("--target", action="store_true", help="add a practice target")
    a = ap.parse_args()
    w, h = map(int, a.size.split("x"))
    sc = stage.reset(w, h, a.samples)
    stage.ground()
    at, length = skirmish() if a.clip == "skirmish" else solo(a.clip, a.target)
    cam = stage.camera(*VIEWS[a.view or ("game" if a.clip == "skirmish" else "close")])
    cam_x = cam.location.x
    loops = a.clip in motion.CLIPS and motion.CLIPS[a.clip][1]
    end = length if a.end is None else a.end
    last = round(end * a.fps) - (1 if loops and end == length else 0)
    os.makedirs(a.out, exist_ok=True)
    # Frames are named by number, so a long clip can be split across processes.
    for f in range(round(a.start * a.fps), last + 1, a.every):
        cam.location.x = cam_x + at(f / a.fps)
        sc.render.filepath = os.path.join(a.out, f"{f:04d}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
