"""Motion for Glint, the robot runner: a light machine that pushes one wide crescent blade ahead of itself.

Pure Python, like keystone.py. Joints and outline points come from the model (glint_shape.json).
Frame: the robot faces +X with its left at +Y. Angles are changes from the model's rest pose,
which is a full stride with the body leaning forward.

Glint sprints low, and head and blade stay level while the body works under them. It strikes in one
line from the back foot to the blade, and holds that line for a moment, because the line is what
shows from the game camera.
"""
import json
import math
import os

import numpy as np

from keystone import _align, _bend, _hinge
from motion import rx, ry, rz, track

SPEED = 4.6     # metres per second
PERIOD = 0.5    # seconds for two steps
DUTY = 0.29     # share of the cycle that each foot is planted; in between, Glint flies

CLIPS = {
    "move": (PERIOD, True, {"step_l": 0.0, "step_r": PERIOD / 2}),
    "attack": (0.80, True, {"contact": 0.32}),
    "idle": (2.40, True, {}),
    "hit": (0.40, False, {}),
    "death": (1.70, False, {"ground": 0.52}),
}

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "glint_shape.json")) as f:
    _shape = json.load(f)
JOINTS = {k: np.array(v) for k, v in _shape["joints"].items()}
OUTLINE = {k: np.array(v) for k, v in _shape["outline"].items()}
GRIP = {s: np.array(v) for s, v in _shape["grips"].items()}
FOOT = {s: np.array(_shape["toes"][s]) - JOINTS["foot." + s] for s in "LR"}
TOE, SOLE = FOOT["L"][0], JOINTS["foot.L"][2]  # from the ankle forward to the toe tip, and down to the ground

# Feet are given on the ground under the ball of the foot, relative to the ankle's place when flat.
READY = dict(
    px=0.0, py=0.0, pz=0.440, pyaw=0.10, ppitch=0.04, proll=0.0,
    cyaw=0.0, cpitch=0.02, croll=0.0, hyaw=0.0, hpitch=0.0, hroll=0.0,
    bx=0.0, by=0.0, bz=0.02, byaw=0.0, bpitch=0.0, broll=0.0, bfree=0.0,
    lx=0.17, ly=0.13, lz=0.0, lp=0.0, rx=-0.34, ry=-0.13, rz=0.0, rp=0.35,
    floor=0.0,
)


def _curve(u, *points):
    """A smooth path through (time, value) points, without holds."""
    T, V = zip(*points)
    i = min(max(np.searchsorted(T, u) - 1, 0), len(T) - 2)
    slope = lambda j: (V[min(j + 1, len(V) - 1)] - V[max(j - 1, 0)]) / (T[min(j + 1, len(T) - 1)] - T[max(j - 1, 0)])
    h = T[i + 1] - T[i]
    s = (u - T[i]) / h
    a, b = slope(i) * h, slope(i + 1) * h
    return (2 * s**3 - 3 * s**2 + 1) * V[i] + (s**3 - 2 * s**2 + s) * a + (3 * s**2 - 2 * s**3) * V[i + 1] + (s**3 - s**2) * b


def _stride(phase):
    """Phase 0 is the touchdown. Returns the foot's place, lift and pitch."""
    ground = SPEED * PERIOD * DUTY
    front, back = 0.44 * ground, -0.56 * ground
    if phase < DUTY:
        u = phase / DUTY
        # Planted: moves back at exactly the running speed. The heel peels off for the push.
        return front - ground * u, 0.0, 0.85 * max(0.0, (u - 0.35) / 0.65) ** 1.5
    u = (phase - DUTY) / (1 - DUTY)
    # The heel whips up behind, the knee drives through, and the foot reaches and claws back down.
    x = _curve(u, (0, back), (0.16, back - 0.10), (0.42, back + 0.16), (0.72, front - 0.02), (0.90, front + 0.07), (1, front))
    z = _curve(u, (0, 0), (0.18, 0.13), (0.42, 0.20), (0.70, 0.15), (0.90, 0.045), (1, 0))
    p = _curve(u, (0, 0.85), (0.16, 1.35), (0.42, 1.10), (0.72, 0.10), (0.90, -0.22), (1, 0))
    return x, z, p


def _move(t):
    c = dict(READY)
    ph = (t / PERIOD) % 1
    c["lx"], c["lz"], c["lp"] = _stride(ph)
    c["rx"], c["rz"], c["rp"] = _stride((ph + 0.5) % 1)
    c["ly"], c["ry"] = 0.10, -0.10
    w = 2 * math.pi * ph
    # Lowest just after each touchdown, highest in the air between them.
    bounce = math.cos(2 * w - 2 * math.pi * 2 * 0.13)
    c["pz"] = 0.492 - 0.030 * bounce
    c["ppitch"] = 0.17 - 0.03 * bounce
    c["pyaw"] = -0.24 * math.cos(w - 0.2)
    c["proll"] = 0.07 * math.sin(w - 0.2)
    # The chest counters the hips. Spring between them keeps the blade almost still.
    c["cyaw"] = 0.36 * math.cos(w - 0.45)
    c["cpitch"] = 0.03 + 0.03 * math.cos(2 * w - 2.4)
    c["croll"] = -0.10 * math.sin(w - 0.3)
    c["bx"] = 0.03
    c["bz"] = -0.005 + 0.018 * math.cos(2 * w - 2.6)
    c["byaw"] = 0.10 * math.cos(w - 0.8)
    c["broll"] = 0.09 * math.sin(w - 0.6)
    c["bpitch"] = 0.05
    c["hpitch"] = 0.03
    return c


def _attack(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # 0.00-0.20 coil   0.20-0.24 latched   0.24 fire   0.32 contact, held to 0.42   0.80 ready
    # Coils down onto the back foot, with the blade turned away over the far side.
    add("px", (0, 0), (0.17, -0.13, "out"), (0.24, -0.15), (0.32, 0.29, "in"), (0.42, 0.31), (0.60, 0.08), (0.78, 0, "settle"))
    add("pz", (0, 0), (0.17, -0.075, "out"), (0.24, -0.085), (0.32, -0.060, "in"), (0.42, -0.075), (0.60, 0.01), (0.78, 0, "settle"))
    add("ppitch", (0, 0), (0.18, -0.10, "out"), (0.24, -0.10), (0.32, 0.42, "in"), (0.42, 0.45), (0.62, 0.02), (0.78, 0))
    add("pyaw", (0, 0), (0.18, 0.30, "out"), (0.24, 0.34), (0.31, -0.16, "in"), (0.42, -0.18), (0.70, 0))
    add("cyaw", (0, 0), (0.19, 0.42, "out"), (0.25, 0.46), (0.32, -0.20, "in"), (0.42, -0.26), (0.74, 0, "settle"))
    add("cpitch", (0, 0), (0.18, -0.08, "out"), (0.25, -0.08), (0.32, 0.12, "in"), (0.42, 0.14), (0.66, 0))
    add("croll", (0, 0), (0.19, -0.10, "out"), (0.25, -0.10), (0.32, 0.06, "in"), (0.70, 0))
    # The blade fires last, scything across as it drives forward, and stops dead.
    add("byaw", (0, 0), (0.20, 0.62, "out"), (0.255, 0.68), (0.32, -0.30, "in"), (0.36, -0.38, "out"), (0.44, -0.38), (0.72, 0, "servo"))
    add("bx", (0, 0), (0.19, -0.10, "out"), (0.25, -0.11), (0.32, 0.12, "in"), (0.43, 0.13), (0.66, 0))
    add("by", (0, 0), (0.19, 0.06, "out"), (0.25, 0.07), (0.32, -0.01, "in"), (0.66, 0))
    add("bz", (0, 0), (0.19, 0.10, "out"), (0.25, 0.11), (0.32, -0.02, "in"), (0.43, -0.03), (0.66, 0))
    add("broll", (0, 0), (0.20, 0.34, "out"), (0.255, 0.36), (0.32, -0.06, "in"), (0.44, -0.08), (0.70, 0))
    # The front foot steps into the strike; the back foot pushes off its toe.
    add("lx", (0.235, 0), (0.31, 0.38, "in"), (0.50, 0.38), (0.66, 0))
    add("lz", (0.19, 0), (0.25, 0.08, "out"), (0.31, 0, "in"), (0.50, 0), (0.58, 0.05, "out"), (0.66, 0, "in"))
    add("rp", (0, 0), (0.18, -0.20), (0.24, -0.15), (0.32, 0.50, "in"), (0.44, 0.55), (0.66, 0))
    add("hpitch", (0, 0), (0.18, -0.06), (0.32, 0.10, "in"), (0.46, 0.08), (0.66, 0))
    return c


def _idle(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    w = 2 * math.pi * t / CLIPS["idle"][0]
    # Never quite still: a runner on its toes, twice as quick as the tank.
    c["pz"] += 0.012 * (math.cos(2 * w) - 1)
    c["py"] += 0.014 * math.sin(w)
    c["proll"] += 0.025 * math.sin(w)
    c["bz"] += 0.010 * (math.cos(2 * w - 0.7) - math.cos(0.7))
    c["broll"] += 0.05 * (math.sin(w - 0.5) + math.sin(0.5))
    # Snaps its head to a sound, then tests the blade.
    add("hyaw", (0.30, 0), (0.40, 0.55, "servo"), (0.85, 0.55), (0.97, -0.40, "servo"), (1.40, -0.40), (1.52, 0, "servo"))
    add("cyaw", (0.36, 0), (0.60, 0.08), (0.90, 0.08), (1.20, -0.06), (1.45, -0.06), (1.75, 0))
    add("byaw", (1.62, 0), (1.74, 0.24, "servo"), (1.88, 0.24), (1.98, -0.08, "in"), (2.20, 0, "settle"))
    return c


def _hit(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # Light, so a blow throws it further than the tank, and it is back on its toes sooner.
    add("px", (0, 0), (0.06, -0.10, "out"), (0.14, -0.10), (0.36, 0, "settle"))
    add("pz", (0, 0), (0.08, -0.05, "out"), (0.36, 0, "settle"))
    add("ppitch", (0, 0), (0.05, -0.20, "out"), (0.12, -0.18), (0.36, 0, "settle"))
    add("cpitch", (0, 0), (0.07, -0.20, "out"), (0.38, 0, "settle"))
    add("cyaw", (0, 0), (0.07, -0.22, "out"), (0.38, 0, "settle"))
    add("hpitch", (0, 0), (0.05, 0.16, "out"), (0.11, -0.22, "out"), (0.36, 0, "settle"))
    add("bz", (0, 0), (0.08, 0.07, "out"), (0.36, 0, "settle"))
    add("byaw", (0, 0), (0.08, -0.26, "out"), (0.39, 0, "settle"))
    return c


def _death(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # Struck upright, its legs go, and its own speed carries it over the blade onto its face.
    add("px", (0, 0), (0.07, -0.08, "out"), (0.52, 0.26, "in"), (0.90, 0.40, "out"))
    c["pz"] = track(t, (0, READY["pz"]), (0.07, 0.47, "out"), (0.52, 0.17, "fall"), (0.66, 0.22, "out"), (0.80, 0.16, "fall"))
    add("ppitch", (0, 0), (0.07, -0.26, "out"), (0.52, 0.72, "in"), (0.70, 0.62, "out"), (0.84, 0.74, "fall"))
    add("cpitch", (0, 0), (0.08, -0.18, "out"), (0.54, 0.22, "in"), (0.90, 0.16))
    add("cyaw", (0, 0), (0.08, -0.30, "out"), (0.52, 0.24), (0.90, 0.20))
    add("proll", (0, 0), (0.52, 0.10), (0.84, 0.16))
    add("hpitch", (0, 0), (0.06, -0.30, "out"), (0.30, -0.10), (0.54, 0.62, "in"), (0.68, 0.42, "out"), (0.82, 0.66, "fall"))
    add("hyaw", (0.40, 0), (0.60, 0.34), (0.90, 0.40))
    add("hroll", (0.40, 0), (0.60, -0.20), (0.90, -0.24))
    # The blade leaves the hands, lands flat and rocks to a stop.
    c["bfree"] = track(t, (0.06, 0), (0.30, 1))
    fall = track(t, (0, 0.50), (0.12, 0.60, "out"), (0.46, 0.05, "fall"), (0.56, 0.12, "out"), (0.66, 0.05, "fall"))
    c["bz"] = c["bfree"] * fall + (1 - c["bfree"]) * (READY["bz"] + track(t, (0, 0), (0.12, 0.10, "out")))
    c["bx"] = c["bfree"] * track(t, (0, 0.62), (0.46, 0.98), (0.80, 1.10, "out"))
    c["by"] = c["bfree"] * -0.10
    add("byaw", (0, 0), (0.46, 0.34), (0.90, 0.52, "out"))
    add("broll", (0, 0), (0.24, -0.30, "out"), (0.46, 0, "in"), (0.56, 0.12, "out"), (0.66, 0, "in"))
    # Feet drag behind; one kicks up on the landing and drops.
    add("lx", (0.05, 0), (0.52, -0.72), (0.90, -0.62))
    add("lp", (0.05, 0), (0.52, 1.10), (0.90, 1.05))
    add("lz", (0.42, 0), (0.60, 0.16, "out"), (0.82, 0, "fall"))
    add("rx", (0.05, 0), (0.52, -0.22), (0.90, -0.16))
    add("rp", (0.05, 0), (0.52, 0.95))
    c["floor"] = 1.0
    return c


def sample(clip, t):
    length, loops, _ = CLIPS[clip]
    t = t % length if loops else min(max(t, 0), length)
    return {"move": _move, "attack": _attack, "idle": _idle, "hit": _hit, "death": _death}[clip](t)


# ---------------------------------------------------------------- solving

def _tilt(v):
    return math.atan2(v[2], v[0])


def solve(c, J=None):
    """Returns {bone: (rotation from rest, joint position)}."""
    J = JOINTS if J is None else {k: np.asarray(v, float) for k, v in J.items()}
    W = {"root": (np.eye(3), np.zeros(3))}

    def hang(bone, parent, R):
        Rp, Pp = W[parent]
        W[bone] = (R, Pp + Rp @ (J[bone] - J[parent]))
    R_hip = rz(c["pyaw"]) @ ry(c["ppitch"]) @ rx(c["proll"])
    W["hips"] = (R_hip, np.array([J["hips"][0] + c["px"], c["py"], c["pz"]]))
    twist = lambda u: rz(c["cyaw"] * u) @ ry(c["cpitch"] * u) @ rx(c["croll"] * u)
    hang("spine", "hips", R_hip @ twist(0.5))
    R_ch = R_hip @ twist(1.0)
    hang("chest", "spine", R_ch)
    hang("head", "chest", rz(c["hyaw"] + 0.12 * (c["pyaw"] + c["cyaw"])) @ ry(c["hpitch"]) @ rx(c["hroll"]))
    # The blade is steered in the unit's frame, so it stays level over the working body.
    carried = W["hips"][1] + J["blade"] - J["hips"] + [c["bx"], c["by"], c["bz"]]
    loose = np.array([c["bx"], c["by"], c["bz"]])
    R_bl = rz(c["byaw"]) @ ry(c["bpitch"]) @ rx(c["broll"])
    W["blade"] = (R_bl, (1 - c["bfree"]) * carried + c["bfree"] * loose)
    for s, sign in (("L", 1), ("R", -1)):
        # Both hands push the blade.
        shoulder = W["chest"][1] + R_ch @ (J["upper." + s] - J["chest"])
        grip = W["blade"][1] + R_bl @ (GRIP[s] - J["blade"])
        up0, fo0 = J["fore." + s] - J["upper." + s], GRIP[s] - J["fore." + s]
        elbow, hand = _bend(shoulder, grip, np.linalg.norm(up0), np.linalg.norm(fo0), np.array([-0.35, sign * 1.0, -0.45]))
        R_up = _align(R_ch @ up0, elbow - shoulder) @ R_ch
        W["upper." + s] = (R_up, shoulder)
        W["fore." + s] = (_align(R_up @ fo0, hand - elbow) @ R_up, elbow)
        # Legs. The left foot stands flat in the rest pose; the right one is turned to match it.
        hang("thigh." + s, "hips", np.eye(3))
        hip = W["thigh." + s][1]
        k = s.lower()
        ankle = np.array([TOE, 0, 0]) + ry(c[k + "p"]) @ np.array([-TOE, 0, SOLE])
        ankle += [c[k + "x"], c[k + "y"], c[k + "z"]]
        th0, sh0 = J["shin." + s] - J["thigh." + s], J["foot." + s] - J["shin." + s]
        knee, end = _bend(hip, ankle, np.linalg.norm(th0), np.linalg.norm(sh0), np.array([1.0, sign * 0.12, 0.1]))
        Y = np.array([0, 1.0, 0])
        W["thigh." + s] = (_hinge(knee - hip, Y) @ _hinge(th0, Y).T, hip)
        W["shin." + s] = (_hinge(end - knee, Y) @ _hinge(sh0, Y).T, knee)
        flat = ry(_tilt(FOOT[s]) - _tilt(FOOT["L"]))
        W["foot." + s] = (ry(c[k + "p"]) @ flat, end)
    if c["floor"]:
        # Falling: nothing may sink into the ground, so the whole body rests on what touches first.
        lift = c["floor"] * max(0.0, -lowest(W, J, skip=("blade", "root")))
        for b, (R, P) in W.items():
            if b not in ("blade", "root"):
                W[b] = (R, P + [0, 0, lift])
    return W


def lowest(W, J=None, skip=()):
    J = JOINTS if J is None else J
    return min((P + (OUTLINE[b] - J[b]) @ R.T)[:, 2].min() for b, (R, P) in W.items() if b in OUTLINE and b not in skip)
