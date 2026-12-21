"""Robot motion on Keystone, the finished robot tank.

Keystone carries a city gate as a shield on its left arm and a ram fist on its
right. This file turns the shared robot motion (motion.py) into poses for that
skeleton. It is pure Python; joints come from the model's own rig, so small
changes to the model need no changes here.

Frame: as in motion.py, the robot faces +X with its left at +Y.
"""
import math

import numpy as np

import motion as m
from motion import rx, ry, rz, track

SPEED = 1.55    # metres per second
PERIOD = 1.0    # seconds for two steps
STRIDE = SPEED * PERIOD / (m.MARCH_SPEED * m.MARCH_PERIOD)
RAM = 0.36      # how far the fist leaves the forearm

CLIPS = {
    "march": (PERIOD, True, {"step_l": 0.0, "step_r": PERIOD / 2}),
    "attack": (1.20, True, m.CLIPS["attack"][2]),
    "idle": m.CLIPS["idle"],
    "hit": m.CLIPS["hit"],
    "death": (2.40, False, {"contact": 0.0, "knees": 0.62, "gate_down": 1.36, "ground": 1.46, "lights_out": 1.80}),
}

# Gate and right arm in the ready stance. The gate faces the enemy but is turned
# a little towards the camera, so its painted face shows in the game view.
# Carried well clear of the body: the gap between gate, body and fist is what
# keeps the outline open from above.
GATE = dict(gx=1.06, gy=0.56, gz=1.10, gyaw=-0.50, gpitch=-0.06, groll=0.0)
ARM = dict(ks=-0.42, kout=0.42, kaim=-0.10, kyaw=-0.18)


def _stance(c, wide=1.45, low=-0.05):
    c = dict(c)
    c["lx"] *= wide
    c["rx"] *= wide
    c["pz"] += low
    return c


def _attack(t):
    c = _stance(m.sample("attack", t))
    c["ram"] = c["ram"] * RAM / 0.46 if c["ram"] > 0 else c["ram"] * 0.15
    c["cyaw"] = max(c["cyaw"], c["cyaw"] * 0.72)  # turned further, the big shoulder would hide the fist
    c.update(GATE, **ARM)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))

    def load(a, b, creep):
        return (0, 0), (0.14, a, "out"), (0.18, a), (0.30, b, "out"), (0.40, creep)
    # The gate shuts across the body while the fist loads behind it, then swings
    # wide open as the counterweight. It is the last thing to stop moving.
    add("gyaw", *load(-0.10, -0.24, -0.28), (0.51, 0.72, "in"), (0.63, 0.84, "out"), (0.80, 0.62), (1.18, 0, "settle"))
    add("gx", *load(0.03, 0.08, 0.10), (0.51, -0.20, "in"), (0.64, -0.25, "out"), (1.18, 0, "settle"))
    add("gy", *load(-0.03, -0.09, -0.11), (0.51, 0.42, "in"), (0.64, 0.50, "out"), (1.18, 0, "settle"))
    add("gz", *load(-0.02, -0.03, -0.04), (0.52, 0.06, "in"), (0.66, 0.10, "out"), (0.92, -0.03, "fall"), (1.14, 0))
    add("groll", (0.42, 0), (0.56, 0.10, "out"), (0.74, -0.06), (1.10, 0))
    # Right arm: cocks back and out in two clicks, so the fist loads in the open on
    # the camera's side of the body. Then hips, chest, shoulder, fist.
    add("ks", (0.02, 0), (0.16, -0.20, "out"), (0.20, -0.20), (0.31, -0.36, "out"), (0.43, -0.40), (0.505, 1.36, "in"), (0.60, 1.42),
        (0.76, 0.62, "out"), (1.17, 0, "settle"))
    add("kout", (0, 0), (0.14, 0.34, "out"), (0.18, 0.34), (0.30, 0.70, "out"), (0.42, 0.78), (0.50, -0.32, "in"), (0.60, -0.32), (0.80, 0.04), (1.1, 0))
    add("kaim", (0, 0), (0.14, -0.24, "out"), (0.18, -0.24), (0.30, -0.54, "out"), (0.41, -0.58), (0.50, 0.08, "in"), (0.60, 0.08), (0.73, 0.44, "out"), (0.82, 0.38), (1.00, -0.06), (1.18, 0))
    add("kyaw", (0, 0), (0.14, -0.42, "out"), (0.18, -0.42), (0.30, -0.78, "out"), (0.41, -0.86), (0.50, 0.28, "in"), (0.60, 0.30), (1.10, 0))
    return c


def _march(t):
    ph = (t / PERIOD) % 1
    c = dict(m.sample("march", ph * m.MARCH_PERIOD))
    for k in ("lx", "rx"):
        c[k] *= STRIDE
    for k in ("lz", "rz"):
        c[k] *= 1.05
    half = (ph * 2) % 1
    w = 2 * math.pi * ph
    c["pz"] = -0.05 + 1.12 * c["pz"]
    c["cyaw"] *= 0.85
    c["py"] *= 1.15
    c["ram"] = 0.0
    c.update(GATE, **ARM)
    # The gate is dead weight: it sinks after each stamp and sways a beat late.
    sink = track(half, (0, -0.030), (0.10, -0.020), (0.34, -0.085), (0.62, 0.000), (1, -0.030))
    c["gz"] = 1.18 + 1.5 * sink
    c["gx"] = 1.05 + 0.055 * math.cos(w - 1.0)
    c["gy"] = 0.60 + 0.050 * math.sin(w - 0.3)
    c["gyaw"] = -0.46 + 0.10 * math.cos(w - 1.0)
    c["gpitch"] = -0.10 + track(half, (0, 0), (0.30, 0.055), (0.70, -0.02), (1, 0))
    c["groll"] = 0.045 * math.sin(w - 0.7)
    # The ram arm swings from the shoulder, fist trailing the elbow.
    c["ks"] = -0.06 + 0.46 * math.cos(w - 0.55)
    c["kout"] = 0.50 + 0.06 * math.cos(2 * w - 0.9)
    c["kaim"] = -0.90 + 0.30 * math.cos(w - 1.05) - track(half, (0, 0), (0.30, 0.07), (1, 0))
    c["kyaw"] = -0.22 + 0.05 * math.cos(w - 0.8)
    return c


def _idle(t):
    c = _stance(m.sample("idle", t))
    c["ram"] = max(0.0, c["ram"] * 0.5)
    c.update(GATE, **ARM)
    w = 2 * math.pi * t / CLIPS["idle"][0]
    # The gate settles with the breath of the hydraulics, then is hitched back up.
    c["gz"] += -0.022 * (1 - math.cos(w)) + track(t, (2.50, 0), (2.70, 0.05, "servo"), (2.90, 0.05), (3.02, 0, "in"))
    c["gyaw"] += 0.03 * math.sin(w)
    # Fist check: draws back one click and returns.
    c["ks"] += track(t, (2.55, 0), (2.76, -0.16, "servo"), (2.94, -0.16), (3.34, 0, "settle"))
    c["kaim"] += track(t, (0.4, 0), (1.2, -0.05), (2.5, -0.05), (2.8, 0.04), (3.4, 0))
    return c


def _hit(t):
    c = _stance(m.sample("hit", t))
    c["ram"] = 0.0
    c.update(GATE, **ARM)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # The gate takes the blow: driven back into the shoulder, and rings on.
    add("gx", (0, 0), (0.05, -0.13, "out"), (0.11, -0.14), (0.56, 0, "settle"))
    add("gpitch", (0, 0), (0.05, -0.20, "out"), (0.11, -0.22), (0.58, 0, "settle"))
    add("gyaw", (0, 0), (0.06, 0.22, "out"), (0.56, 0, "settle"))
    add("gz", (0, 0), (0.08, 0.05, "out"), (0.22, -0.04, "fall"), (0.50, 0))
    add("ks", (0, 0), (0.10, 0.34, "out"), (0.56, 0, "settle"))
    add("kaim", (0, 0), (0.10, 0.26, "out"), (0.56, 0, "settle"))
    return c


def _death(t):
    base = m.sample("death", t)
    c = _stance(base, low=0.0)
    c["pz"] = base["pz"] * 1.16 - 0.05 * track(t, (0, 1), (0.6, 0))
    c["ram"] = track(t, (1.30, 0), (1.52, 0.12, "out"))
    c.update(GATE, **ARM)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # Drops to the knees behind the gate and hangs on it. Then the gate goes
    # over like a felled door, and the machine comes down on top of it.
    c["gfree"] = track(t, (0.05, 0), (0.45, 1))  # the gate now stands on the ground, not on the body
    c["gz"] = track(t, (0, GATE["gz"]), (0.10, 1.16, "out"), (0.50, 0.95, "fall"), (0.56, 0.98, "out"), (0.62, 0.95, "fall"), (1.06, 0.95),
                    (1.36, 0.44, "fall"), (1.43, 0.50, "out"), (1.50, 0.44, "fall"))
    c["gx"] = track(t, (0, GATE["gx"]), (0.08, 0.80, "out"), (0.50, 0.94), (1.06, 0.98), (1.36, 1.55, "fall"), (1.50, 1.58, "out"))
    c["gy"] = track(t, (0, GATE["gy"]), (0.50, 0.36), (1.06, 0.36), (1.36, 0.30))
    c["gyaw"] = track(t, (0, GATE["gyaw"]), (0.08, -0.30, "out"), (0.50, -0.36), (1.06, -0.34), (1.36, -0.22))
    add("gpitch", (0, 0), (0.08, -0.18, "out"), (0.50, 0.04), (0.98, 0.0), (1.06, 0.03), (1.36, math.pi / 2 + 0.06, "fall"), (1.43, 1.50, "out"), (1.50, math.pi / 2 + 0.06, "fall"))
    # Tipping over its bottom edge, the gate can never sink into the ground.
    tip = max(0.0, c["gpitch"])
    c["gz"] = max(c["gz"], c["gfree"] * (0.93 * math.cos(tip) + 0.43 * math.sin(tip)))
    over = track(t, (1.10, 0), (1.42, 1, "fall"))
    c["ppitch"] -= 0.22 * over
    c["cpitch"] -= 0.26 * over
    c["hpitch"] -= 0.25 * over
    c["pz"] += 0.10 * over
    add("ks", (0, 0), (0.10, 0.50, "out"), (0.30, 0.42), (0.70, 0.30, "fall"), (1.10, 0.42), (1.48, 1.35, "fall"), (1.58, 1.27, "out"), (1.70, 1.35, "fall"))
    add("kaim", (0, 0), (0.12, 0.34, "out"), (0.30, 0.10), (0.68, -0.62, "fall"), (0.78, -0.50, "out"), (0.88, -0.60, "fall"), (1.10, -0.45),
        (1.48, 0.0, "fall"), (1.58, 0.10, "out"), (1.70, 0.02, "fall"))
    add("kout", (0, 0), (1.10, 0.10), (1.48, 0.22))
    return c


def sample(clip, t):
    length, loops, _ = CLIPS[clip]
    t = t % length if loops else min(max(t, 0), length)
    return {"march": _march, "attack": _attack, "idle": _idle, "hit": _hit, "death": _death}[clip](t)


# ---------------------------------------------------------------- solving

def _unit(v):
    return v / np.linalg.norm(v)


def _align(a, b):
    """Smallest rotation taking direction a to direction b."""
    a, b = _unit(a), _unit(b)
    v = np.cross(a, b)
    s, c = np.linalg.norm(v), float(a @ b)
    if s < 1e-9:
        return np.eye(3)
    k = v / s
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + s * K + (1 - c) * K @ K


def _hinge(d, side):
    d = _unit(d)
    side = _unit(side - d * (side @ d))
    return np.column_stack([np.cross(side, d), side, d])


def _bend(root, tip, l1, l2, pole):
    """Middle joint of a two-part limb that bends towards pole."""
    d = tip - root
    dist = min(np.linalg.norm(d), (l1 + l2) * 0.9995)
    d = _unit(d)
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    p = _unit(pole - d * (pole @ d))
    return root + d * a + p * math.sqrt(max(0, l1 * l1 - a * a)), root + d * dist


def solve(c, J):
    """Returns {bone: (rotation from rest, joint position)} for joints J."""
    J = {k: np.asarray(v, float) for k, v in J.items()}
    W = {"root": (np.eye(3), np.zeros(3))}

    def hang(bone, parent, R):
        Rp, Pp = W[parent]
        W[bone] = (R, Pp + Rp @ (J[bone] - J[parent]))
    R_pel = rz(c["pyaw"]) @ ry(c["ppitch"]) @ rx(c["proll"])
    W["hips"] = (R_pel, J["hips"] + [c["px"], c["py"], c["pz"]])
    twist = lambda u: rz(c["cyaw"] * u) @ ry(c["cpitch"] * u) @ rx(c["croll"] * u)
    hang("spine", "hips", R_pel @ twist(0.4))
    R_ch = R_pel @ twist(1.0)
    hang("chest", "spine", R_ch)
    # Eyes stay on the enemy, but a heavy neck lets a little body turn through.
    hang("head", "chest", rz(c["hyaw"] + 0.18 * (c["cyaw"] + c["pyaw"])) @ ry(c["hpitch"]) @ rx(c["hroll"]))
    jolt, tilt = c.get("pauldron", 0), c.get("pauldron_tilt", 0)
    for s, sign in (("L", 1), ("R", -1)):
        # Shoulder armour rides on springs.
        hang("clav." + s, "chest", R_ch @ rx(sign * jolt * 2.2) @ ry(0.45 * tilt))
        if "vent." + s in J:
            # Back petals flare outwards when the machine dumps heat.
            hang("vent." + s, "chest", R_ch @ rx(-sign * 0.75 * c["vent"]))
        # Legs
        hang("thigh." + s, "hips", np.eye(3))
        hip = W["thigh." + s][1]
        k = s.lower()
        p = c[k + "p"]
        foot = J["foot." + s]
        toe = 0.30 if p > 0 else -0.22
        ankle = np.array([toe, 0, 0]) + ry(p) @ np.array([-toe, 0, foot[2]])
        ankle += [c[k + "x"], foot[1], c[k + "z"]]
        th0, sh0 = J["shin." + s] - J["thigh." + s], foot - J["shin." + s]
        knee, end = _bend(hip, ankle, np.linalg.norm(th0), np.linalg.norm(sh0), np.array([1.0, sign * 0.10, 0]))
        Y = np.array([0, 1.0, 0])
        W["thigh." + s] = (_hinge(knee - hip, Y) @ _hinge(th0, Y).T, hip)
        W["shin." + s] = (_hinge(end - knee, Y) @ _hinge(sh0, Y).T, knee)
        W["foot." + s] = (ry(p), end)
    # Right arm: shoulder swings, forearm is aimed in the unit's frame.
    hang("upper.R", "clav.R", R_ch @ rx(-c["kout"]) @ ry(-c["ks"]))
    fore0 = J["hand.R"] - J["fore.R"]
    hang("fore.R", "upper.R", rz(c["kyaw"]) @ ry(-(math.pi / 2 + c["kaim"])) @ _align(fore0, np.array([0, 0, -1.0])))
    hang("hand.R", "fore.R", W["fore.R"][0])
    W["hand.R"] = (W["hand.R"][0], W["hand.R"][1] + W["hand.R"][0] @ _unit(fore0) * c["ram"])
    # Left arm follows the gate it is holding.
    R_gate = rz(c["gyaw"]) @ ry(c["gpitch"]) @ rx(c["groll"])
    held = 1.0 - c.get("gfree", 0.0)  # how much the gate rides along with the hips
    P_gate = np.array([c["gx"] + held * 0.6 * c["px"], c["gy"] + held * c["py"], c["gz"] + held * 0.6 * (c["pz"] - m.READY["pz"])])
    hang("upper.L", "clav.L", np.eye(3))
    shoulder = W["upper.L"][1]
    up0, fo0 = J["fore.L"] - J["upper.L"], J["hand.L"] - J["fore.L"]
    grip = np.array([0.05, 0.0, -0.20])
    R_fore = R_ch
    for _ in range(12):
        elbow, wrist = _bend(shoulder, P_gate - R_fore @ grip, np.linalg.norm(up0), np.linalg.norm(fo0), np.array([-0.5, 0.9, -0.6]))
        R_up = _align(R_ch @ up0, elbow - shoulder) @ R_ch
        R_fore = _align(R_up @ fo0, wrist - elbow) @ R_up
    W["upper.L"] = (R_up, shoulder)
    W["fore.L"] = (R_fore, elbow)
    W["hand.L"] = (R_fore, wrist)
    W["gate"] = (R_gate, wrist + R_fore @ grip)
    return W
