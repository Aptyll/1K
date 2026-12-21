"""Checks a motion must pass before anyone looks at it. Run: python test_motion.py"""
import json
import os

import numpy as np

import glint as g
import keystone as k
import motion as m


def foot_points(W, s):
    R, P = W["foot_" + s]
    # sole corners relative to the ankle: heel and toe
    return [P + R @ np.array([x, 0, -m.ANKLE]) for x in (-0.18, -0.14, 0.24, 0.30)]


def check(clip):
    poses, ch = m.bake(clip)
    Ws = [m.world(p) for p in poses]
    length, loops, events = m.CLIPS[clip]
    bad = []
    if abs(length * m.FPS - round(length * m.FPS)) > 1e-6:
        bad.append("length is not a whole number of frames")
    # legs never stretch past their length
    for i, W in enumerate(Ws):
        for s in "lr":
            gap = np.linalg.norm(W["shin_" + s][1] + W["shin_" + s][0] @ np.array([0, 0, -m.SHIN]) - _ankle(ch[i], s))
            if gap > 0.004:
                bad.append(f"{clip} t={i / m.FPS:.2f} foot_{s} out of reach by {gap * 100:.1f} cm")
                break
    # soles stay above the ground (knees and body are checked on the meshes)
    low = min(p[2] for W in Ws for s in "lr" for p in foot_points(W, s)[1:3])
    if low < -0.015:
        bad.append(f"{clip} sole goes {-low * 100:.1f} cm underground")
    # loops and ready-to-ready clips close
    if loops or clip == "hit":
        d = max(np.abs(Ws[0][j][k] - Ws[-1][j][k]).max() for j in m.JOINTS for k in (0, 1))
        if d > 0.004:
            bad.append(f"{clip} does not close: {d:.3f}")
    if clip in ("idle", "attack", "hit", "death"):
        ref = m.READY
        d = max(abs(ch[0][k] - ref[k]) for k in ref)
        if d > 1e-6:
            bad.append(f"{clip} does not start in the ready stance ({d:.3f})")
    if clip == "march":
        slide = 0
        for s in "lr":
            for i in range(len(Ws) - 1):
                if ch[i][s + "z"] == 0 and ch[i + 1][s + "z"] == 0:
                    dx = Ws[i + 1]["foot_" + s][1][0] - Ws[i]["foot_" + s][1][0]
                    slide = max(slide, abs(dx + m.MARCH_SPEED / m.FPS))
        if slide > 0.002:
            bad.append(f"march foot slides {slide * 1000:.1f} mm per frame")
    if any(not 0 <= t <= length for t in events.values()):
        bad.append("event outside the clip")
    return bad


def _ankle(c, s):
    p = c[s + "p"]
    toe = 0.24 if p > 0 else -0.14
    a = np.array([toe, 0, 0]) + m.ry(p) @ np.array([-toe, 0, m.ANKLE])
    return np.array([c[s + "x"], m.JOINTS["foot_" + s][1][1], c[s + "z"]]) + a


def check_keystone(clip):
    """The tank's joints as measured from its rig, to catch limbs that cannot reach."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "keystone_joints.json")) as f:
        J = {b: np.array(v) for b, v in json.load(f).items()}
    length, loops, _ = k.CLIPS[clip]
    bad, before = [], None
    for i in range(round(length * m.FPS)):
        c = k.sample(clip, i / m.FPS)
        W = k.solve(c, J)
        for s in "LR":
            R, P = W["foot." + s]
            down = P + R @ np.array([0.0, 0, -J["foot." + s][2]])
            if c[s.lower() + "p"] == 0 and abs(down[2] - c[s.lower() + "z"]) > 0.004:
                bad.append(f"t={i / m.FPS:.2f} foot {s} cannot reach the ground")
        fist = W["hand.R"][1] + W["hand.R"][0] @ np.array([0, 0, -0.6])
        if fist[2] < 0:
            bad.append(f"t={i / m.FPS:.2f} fist goes underground")
        if clip == "march":
            if before is not None:
                for s in "LR":
                    if c[s.lower() + "z"] == 0 == before[0][s.lower() + "z"]:
                        dx = W["foot." + s][1][0] - before[1]["foot." + s][1][0]
                        if abs(dx + k.SPEED / m.FPS) > 0.002:
                            bad.append(f"t={i / m.FPS:.2f} foot {s} slides")
            before = (c, W)
    if loops:
        a, b = k.solve(k.sample(clip, 0), J), k.solve(k.sample(clip, length - 1e-6), J)
        if max(np.abs(a[j][1] - b[j][1]).max() for j in J) > 0.004:
            bad.append("does not close")
    return bad


def check_glint(clip):
    """Legs and arms reach, planted feet do not slide, nothing sinks into the ground, and loops close."""
    length, loops, _ = g.CLIPS[clip]
    bad, before = [], None
    for i in range(round(length * m.FPS) + 1):
        t = min(i / m.FPS, length - 1e-6)
        c = g.sample(clip, t)
        W = g.solve(c)
        if g.lowest(W) < -0.02:
            bad.append(f"t={t:.2f} {-g.lowest(W) * 100:.1f} cm underground")
        for s in "LR":
            fore, blade = W["fore." + s], W["blade"]
            hand = fore[1] + fore[0] @ (g.GRIP[s] - g.JOINTS["fore." + s])
            grip = blade[1] + blade[0] @ (g.GRIP[s] - g.JOINTS["blade"])
            if clip != "death" and np.linalg.norm(hand - grip) > 0.025:
                bad.append(f"t={t:.2f} hand {s} leaves the blade")
            k_ = s.lower()
            ankle = np.array([g.TOE, 0, 0]) + g.ry(c[k_ + "p"]) @ np.array([-g.TOE, 0, g.SOLE])
            ankle += [c[k_ + "x"], c[k_ + "y"], c[k_ + "z"]]
            if clip != "death" and np.linalg.norm(W["foot." + s][1] - ankle) > 0.012:
                bad.append(f"t={t:.2f} leg {s} is {np.linalg.norm(W['foot.' + s][1] - ankle) * 100:.1f} cm too short")
            if clip == "move" and before and c[k_ + "z"] == c[k_ + "p"] == before[0][k_ + "z"] == before[0][k_ + "p"] == 0:
                if abs(W["foot." + s][1][0] - before[1]["foot." + s][1][0] + g.SPEED * (t - before[2])) > 0.003:
                    bad.append(f"t={t:.2f} foot {s} slides")
        before = (c, W, t)
    if loops or clip == "hit":
        a, b = g.solve(g.sample(clip, 0)), g.solve(g.sample(clip, length - 1e-6))
        if max(np.abs(a[j][1] - b[j][1]).max() for j in a) > 0.004:
            bad.append("does not close")
    return bad


if __name__ == "__main__":
    failed = False
    for clip in m.CLIPS:
        problems = check(clip)
        failed |= bool(problems)
        print(clip, "ok" if not problems else "")
        for b in problems[:12]:
            print("   ", b)
    for clip in k.CLIPS:
        problems = check_keystone(clip)
        failed |= bool(problems)
        print("keystone", clip, "ok" if not problems else "")
        for b in problems[:12]:
            print("   ", b)
    for clip in g.CLIPS:
        problems = check_glint(clip)
        failed |= bool(problems)
        print("glint", clip, "ok" if not problems else "")
        for b in problems[:12]:
            print("   ", b)
    raise SystemExit(failed)
