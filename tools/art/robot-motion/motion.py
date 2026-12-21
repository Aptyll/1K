"""Robot motion: idle, march, attack, hit, death.

Pure Python + numpy. No Blender, no renderer, so the game, Blender and the
tests can all share the same source of truth.

Conventions: metres, seconds, radians. Z up. The robot faces +X, its left is +Y.
Every joint's rest orientation is the world axes, so a joint's local rotation is
simply its rotation in the parent's frame.
Pitch is rotation about +Y: positive leans forward. Limb "swing" is the opposite
sign, so positive swing always brings a hanging limb forward.
"""
from __future__ import annotations

import math
from functools import lru_cache

import numpy as np

FPS = 60  # sample rate of baked clips

# joint: (parent, rest position in world space)
JOINTS = {
    "root": (None, (0.0, 0.0, 0.0)),
    "pelvis": ("root", (0.0, 0.0, 0.86)),
    "skirt": ("pelvis", (0.20, 0.0, 0.92)),
    "chest": ("pelvis", (0.0, 0.0, 1.02)),
    "head": ("chest", (0.22, 0.0, 1.78)),
    "aerial": ("chest", (-0.30, 0.26, 1.72)),
    "vent_l": ("chest", (-0.42, 0.17, 1.70)),
    "vent_r": ("chest", (-0.42, -0.17, 1.70)),
    "pauldron_r": ("chest", (0.0, -0.60, 1.58)),
    "upper_arm_r": ("chest", (0.0, -0.62, 1.54)),
    "forearm_r": ("upper_arm_r", (0.0, -0.70, 1.16)),
    "ram_r": ("forearm_r", (0.42, -0.70, 1.16)),
    "upper_arm_l": ("chest", (0.0, 0.56, 1.52)),
    "forearm_l": ("upper_arm_l", (0.0, 0.62, 1.18)),
    "thigh_l": ("pelvis", (0.0, 0.25, 0.86)),
    "shin_l": ("thigh_l", (0.0, 0.25, 0.48)),
    "foot_l": ("shin_l", (0.0, 0.25, 0.10)),
    "thigh_r": ("pelvis", (0.0, -0.25, 0.86)),
    "shin_r": ("thigh_r", (0.0, -0.25, 0.48)),
    "foot_r": ("shin_r", (0.0, -0.25, 0.10)),
}
THIGH = SHIN = 0.38
ANKLE = 0.10

# Combat stance. Idle, attack and hit all start and end here, so they chain
# without blending. March needs a short crossfade (about 0.15 s).
READY = dict(
    px=0.0, py=0.0, pz=-0.09, ppitch=0.04, pyaw=0.0, proll=0.0,
    cyaw=-0.12, cpitch=0.06, croll=0.0,
    hyaw=0.0, hpitch=0.05, hroll=0.0,
    sr=-0.15, out_r=0.06, aim=0.0, aim_yaw=0.0, ram=0.0,
    sl=0.10, out_l=0.10, fl=0.35,
    lx=0.20, lz=0.0, lp=0.0, rx=-0.20, rz=0.0, rp=0.0,
    vent=0.0, glow=1.0, heat=0.15,
)

MARCH_SPEED = 1.35   # metres per second; move the unit at this speed
MARCH_PERIOD = 28 / 30  # two steps
MARCH_DUTY = 0.60    # share of the cycle each foot is planted

CLIPS = {
    #          seconds  loops   events (seconds)
    "idle":   (3.60, True, {}),
    "march":  (MARCH_PERIOD, True, {"step_l": 0.0, "step_r": MARCH_PERIOD / 2}),
    "attack": (1.20, True, {"notch": 0.13, "latch": 0.29, "contact": 0.50, "vent": 0.62}),
    "hit":    (0.60, False, {"contact": 0.0}),
    "death":  (2.40, False, {"contact": 0.0, "knees": 0.62, "ground": 1.42, "lights_out": 1.80}),
}

# ---------------------------------------------------------------- easing

def _ease(kind: str, u: float) -> float:
    if kind == "smooth":
        return u * u * (3 - 2 * u)
    if kind == "in":      # accelerates into the pose: use before a hard stop
        return u ** 3
    if kind == "fall":    # gravity
        return u * u
    if kind == "out":     # leaves fast, arrives softly
        return 1 - (1 - u) ** 3
    if kind == "servo":   # quick, flat-topped: a motor hitting its mark
        return 1 - (1 - u) ** 5
    if kind == "settle":  # arrives early, overshoots once, damps out
        return 1 - math.exp(-6.5 * u) * math.cos(9.5 * u) * (1 - u ** 4)
    if kind == "lin":
        return u
    raise ValueError(kind)


def track(t: float, *keys) -> float:
    """keys: (time, value[, ease used to arrive at this key])."""
    if t <= keys[0][0]:
        return keys[0][1]
    for a, b in zip(keys, keys[1:]):
        if t < b[0]:
            u = (t - a[0]) / (b[0] - a[0])
            return a[1] + (b[1] - a[1]) * _ease(b[2] if len(b) > 2 else "smooth", u)
    return keys[-1][1]

# ---------------------------------------------------------------- clips

def _idle(t):
    c = dict(READY)
    T = CLIPS["idle"][0]
    w = 2 * math.pi * t / T
    # Weight sways between the feet; the knees take it up.
    c["py"] += 0.022 * math.sin(w)
    c["proll"] += 0.020 * math.sin(w)
    c["pz"] += -0.014 + 0.014 * math.cos(2 * w)
    c["croll"] += -0.018 * (math.sin(w - 0.4) + math.sin(0.4))
    # The head scans in servo steps with real holds, not a drift.
    c["hyaw"] += track(t, (0.35, 0), (0.55, 0.42, "servo"), (1.25, 0.42), (1.50, -0.34, "servo"),
                       (2.20, -0.34), (2.42, 0, "servo"))
    # The body follows the look a beat later.
    c["cyaw"] += track(t, (0.48, 0), (1.0, 0.06), (1.38, 0.06), (2.0, -0.05), (2.35, -0.05), (2.9, 0))
    # Readiness check: ram slides back, latches, returns.
    c["ram"] += track(t, (2.55, 0), (2.72, -0.09, "servo"), (2.92, -0.09), (3.02, 0.03, "in"), (3.30, 0, "settle"))
    c["sr"] += track(t, (2.55, 0), (2.78, -0.07, "servo"), (2.94, -0.07), (3.30, 0, "settle"))
    c["vent"] = track(t, (2.95, 0), (3.05, 0.35, "servo"), (3.45, 0))
    c["heat"] += track(t, (2.55, 0), (2.75, 0.35), (3.1, 0.35), (3.5, 0))
    return c


def _march_foot(phase):
    """phase 0 = heel contact. Returns x relative to the hip, lift, pitch."""
    reach = MARCH_SPEED * MARCH_PERIOD * MARCH_DUTY / 2
    if phase < MARCH_DUTY:
        # Planted: moves back at exactly the marching speed, so it never slides.
        u = phase / MARCH_DUTY
        return reach - 2 * reach * u, 0.0, 0.0
    u = (phase - MARCH_DUTY) / (1 - MARCH_DUTY)
    # Lift clean, carry, then stamp: the last part accelerates into the ground.
    x = -reach + 2 * reach * track(u, (0, 0), (0.80, 1.05), (1, 1, "lin"))
    z = track(u, (0, 0), (0.45, 0.25, "out"), (0.66, 0.24), (1, 0, "in"))
    p = track(u, (0, 0), (0.22, 0.42, "out"), (0.72, -0.16), (1, 0, "in"))
    return x, z, p


def _march(t):
    c = dict(READY)
    ph = (t / MARCH_PERIOD) % 1
    c["lx"], c["lz"], c["lp"] = _march_foot(ph)
    c["rx"], c["rz"], c["rp"] = _march_foot((ph + 0.5) % 1)
    half = (ph * 2) % 1  # one step
    w = 2 * math.pi * ph
    # Drops fast onto the planted foot, then pushes up slowly: that is the weight.
    c["pz"] = track(half, (0, -0.110), (0.17, -0.185, "out"), (0.74, -0.075), (1, -0.110, "fall"))
    c["px"] = track(half, (0, 0), (0.17, 0.022, "out"), (0.70, -0.012), (1, 0))
    c["py"] = 0.050 * math.sin(w + 0.35)
    c["proll"] = 0.060 * math.sin(w + 0.35)
    c["pyaw"] = -0.15 * math.cos(w - 0.1)
    c["ppitch"] = 0.12
    # The chest counters the hips and arrives a little after them.
    c["cyaw"] = 0.30 * math.cos(w - 0.50)
    c["cpitch"] = 0.10 + track(half, (0, 0), (0.24, 0.065, "out"), (1, 0))
    c["croll"] = -0.055 * math.sin(w)
    # Dead weight on the end of an arm: the ram dips after each stamp and is
    # hauled level again. It swings less and later than the light arm.
    c["sr"] = -0.10 + 0.26 * math.cos(w - 0.80)
    c["aim"] = -0.03 - track(half, (0, 0.055), (0.12, 0.03), (0.40, 0.165), (1, 0.055))
    c["aim_yaw"] = 0.10 * math.cos(w - 0.95)
    c["sl"] = 0.05 - 0.50 * math.cos(w - 0.55)
    c["fl"] = 0.34 - 0.30 * math.cos(w - 0.95)
    c["ram"] = -0.03 + track(half, (0, 0), (0.08, 0), (0.22, 0.022, "out"), (0.55, 0))
    c["hpitch"] = 0.05
    # The exhaust flaps chuff on every stamp.
    c["vent"] = track(half, (0.02, 0), (0.16, 0.38, "out"), (0.30, 0.30), (0.52, 0, "in"))
    c["heat"] = 0.15 + 0.35 * c["vent"]
    return c


def _attack(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # 0.00-0.14 first notch   0.18-0.31 second notch, latched   0.31-0.40 strain
    # 0.40 fire   0.50 contact, held   0.60 kickback   1.20 ready
    # Two ratchet clicks load it, so the wind-up is alive instead of a freeze.
    def load(a, b, creep):  # notch one, notch two, strain while latched
        return (0, 0), (0.14, a, "out"), (0.18, a), (0.30, b, "out"), (0.40, creep)
    # Fires from the ground up: hips, chest, shoulder, ram. Each starts a beat later.
    add("px", *load(-0.09, -0.17, -0.205), (0.50, 0.26, "in"), (0.60, 0.28), (0.74, 0.12), (1.14, 0, "settle"))
    add("pz", *load(-0.05, -0.12, -0.150), (0.49, -0.06, "in"), (0.58, -0.11, "out"), (0.74, -0.03), (1.14, 0, "settle"))
    add("pyaw", *load(-0.12, -0.23, -0.27), (0.47, 0.22, "in"), (0.60, 0.22), (1.06, 0))
    add("ppitch", *load(-0.03, -0.07, -0.09), (0.50, 0.14, "in"), (0.60, 0.16), (1.06, 0))
    add("cyaw", *load(-0.26, -0.47, -0.54), (0.42, -0.54), (0.50, 0.42, "in"), (0.60, 0.46), (0.74, 0.22), (1.14, 0, "settle"))
    add("cpitch", *load(-0.05, -0.10, -0.13), (0.50, 0.14, "in"), (0.60, 0.18), (0.76, -0.06, "out"), (1.14, 0, "settle"))
    add("croll", *load(0.04, 0.08, 0.10), (0.50, -0.07, "in"), (0.60, -0.08), (1.06, 0))
    add("sr", (0.02, 0), (0.16, -0.40, "out"), (0.20, -0.40), (0.31, -0.74, "out"), (0.43, -0.80), (0.505, 0.86, "in"), (0.60, 0.90),
        (0.75, 0.30, "out"), (1.16, 0, "settle"))
    # Aim: dips and tucks back while loading, dead level at contact, kicks up after.
    add("aim", (0, 0), (0.30, 0.10), (0.43, 0.12), (0.50, 0.0, "in"), (0.60, 0.0), (0.72, 0.30, "out"), (0.80, 0.27), (0.98, -0.07), (1.16, 0))
    add("aim_yaw", (0, 0), (0.30, -0.24), (0.42, -0.26), (0.50, 0.0, "in"), (0.60, 0.02), (0.80, 0.10), (1.10, 0))
    # The ram fires last and stops dead at full reach, then racks home.
    add("ram", (0.03, 0), (0.13, -0.10, "out"), (0.19, -0.10), (0.29, -0.20, "out"), (0.45, -0.20), (0.50, 0.46, "lin"), (0.60, 0.46),
        (0.70, 0.33, "out"), (0.82, 0.33), (0.96, -0.05, "servo"), (1.12, 0, "settle"))
    add("sl", *load(0.35, 0.62, 0.72), (0.50, -0.60, "in"), (0.62, -0.72, "out"), (1.16, 0, "settle"))
    add("fl", *load(0.25, 0.46, 0.52), (0.52, -0.05, "in"), (0.66, -0.25, "out"), (1.16, 0, "settle"))
    add("rp", (0.40, 0), (0.50, 0.40, "in"), (0.60, 0.42), (0.80, 0, "in"))
    # Heat dumps out of the back once the work is done.
    add("vent", (0.60, 0), (0.67, 1.0, "out"), (0.95, 0.9), (1.06, 0, "in"))
    add("heat", (0, 0), (0.14, 0.35), (0.18, 0.35), (0.30, 0.95), (0.44, 1.1), (0.50, 1.5, "in"), (0.62, 0.9), (1.05, 0, "out"))
    add("glow", (0.18, 0), (0.30, 0.5), (0.50, 1.0, "in"), (0.75, 0))
    add("hpitch", (0, 0), (0.30, -0.02), (0.50, 0.10, "in"), (0.56, 0.16, "out"), (0.95, 0))
    return c


def _hit(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # No anticipation: the blow arrives on frame one. Chest first, hips after, head last.
    add("cpitch", (0, 0), (0.05, -0.34, "out"), (0.10, -0.36), (0.55, 0, "settle"))
    add("cyaw", (0, 0), (0.05, -0.26, "out"), (0.10, -0.28), (0.56, 0, "settle"))
    add("croll", (0, 0), (0.05, 0.10, "out"), (0.50, 0, "settle"))
    add("px", (0, 0), (0.09, -0.16, "out"), (0.16, -0.17), (0.58, 0, "settle"))
    add("pz", (0, 0), (0.12, -0.08, "out"), (0.56, 0, "settle"))
    add("ppitch", (0, 0), (0.09, -0.08, "out"), (0.52, 0, "settle"))
    add("hpitch", (0, 0), (0.05, 0.10, "out"), (0.13, -0.30, "out"), (0.52, 0, "settle"))
    add("hyaw", (0, 0), (0.12, -0.24, "out"), (0.50, 0, "settle"))
    add("sr", (0, 0), (0.09, 0.34, "out"), (0.56, 0, "settle"))
    add("aim", (0, 0), (0.09, 0.30, "out"), (0.56, 0, "settle"))
    add("aim_yaw", (0, 0), (0.10, -0.32, "out"), (0.56, 0, "settle"))
    add("sl", (0, 0), (0.09, 0.62, "out"), (0.56, 0, "settle"))
    add("fl", (0, 0), (0.10, 0.45, "out"), (0.56, 0, "settle"))
    add("lp", (0, 0), (0.08, -0.16, "out"), (0.20, 0, "in"))
    add("glow", (0, 0), (0.03, -0.85, "out"), (0.08, 0.6), (0.14, -0.5), (0.22, 0))
    return c


def _death(t):
    c = dict(READY)
    add = lambda k, *keys: c.__setitem__(k, c[k] + track(t, *keys))
    # Struck, power cuts, drops to the knees, tries once to rise, then goes over.
    add("cpitch", (0, 0), (0.06, -0.40, "out"), (0.24, -0.34), (0.62, 0.20, "fall"), (0.72, 0.30, "out"),
        (0.98, 0.10, "servo"), (1.10, 0.12), (1.42, 0.62, "fall"), (1.52, 0.56, "out"), (1.64, 0.60, "fall"))
    add("cyaw", (0, 0), (0.06, -0.34, "out"), (0.30, -0.28), (0.62, 0.02), (1.10, 0.0), (1.42, 0.30, "fall"))
    add("croll", (0, 0), (0.06, 0.12, "out"), (0.62, 0.05), (1.10, 0.05), (1.42, 0.16, "fall"))
    add("ppitch", (0, 0), (0.24, -0.10, "out"), (0.62, 0.06, "fall"), (1.10, 0.02), (1.42, 0.86, "fall"), (1.52, 0.82, "out"), (1.64, 0.85, "fall"))
    add("px", (0, 0), (0.10, -0.18, "out"), (0.28, -0.20), (0.62, 0.02, "fall"), (0.98, -0.04), (1.10, -0.03), (1.42, 0.30, "fall"), (1.60, 0.33, "out"))
    add("pz", (0, 0), (0.12, -0.05, "out"), (0.26, -0.03), (0.62, -0.36, "fall"), (0.69, -0.33, "out"), (0.76, -0.36, "fall"),
        (0.98, -0.29, "servo"), (1.10, -0.30), (1.42, -0.44, "fall"), (1.52, -0.42, "out"), (1.62, -0.44, "fall"))
    add("lx", (0.26, 0), (0.58, -0.42, "smooth"), (1.10, -0.42), (1.42, -0.50, "fall"))
    add("rx", (0.26, 0), (0.60, -0.12, "smooth"), (1.10, -0.12), (1.42, -0.16, "fall"))
    add("lp", (0.26, 0), (0.60, 1.05, "smooth"), (1.10, 1.05), (1.42, 1.25, "fall"))
    add("rp", (0.26, 0), (0.60, 0.95, "smooth"), (1.10, 0.95), (1.42, 1.20, "fall"))
    add("lz", (0.26, 0), (0.60, 0.13, "smooth"))
    add("rz", (0.26, 0), (0.60, 0.13, "smooth"))
    # Dead weight: the ram arm keeps falling after the body stops, and bounces.
    add("sr", (0, 0), (0.10, 0.42, "out"), (0.30, 0.36), (0.70, -0.05, "fall"), (0.80, 0.02, "out"), (1.10, 0.10), (1.46, 1.30, "fall"), (1.56, 1.18, "out"), (1.68, 1.26, "fall"))
    add("aim", (0, 0), (0.12, 0.34, "out"), (0.30, 0.20), (0.68, -0.62, "fall"), (0.78, -0.52, "out"), (0.88, -0.62, "fall"), (1.10, -0.55),
        (1.46, -0.10, "fall"), (1.56, 0.02, "out"), (1.68, -0.08, "fall"))
    add("aim_yaw", (0, 0), (0.10, -0.36, "out"), (0.66, 0.0), (1.10, 0.05), (1.50, 0.40, "fall"))
    add("sl", (0, 0), (0.10, 0.70, "out"), (0.32, 0.55), (0.72, -0.10, "fall"), (0.98, 0.15), (1.50, 1.05, "fall"), (1.60, 0.98, "out"), (1.72, 1.05, "fall"))
    add("fl", (0, 0), (0.12, 0.50, "out"), (0.74, -0.60, "fall"), (1.10, -0.40), (1.50, 0.70, "fall"), (1.72, 0.62))
    add("hpitch", (0, 0), (0.05, 0.10, "out"), (0.15, -0.34, "out"), (0.30, -0.20), (0.68, 0.62, "fall"), (0.76, 0.52, "out"),
        (0.98, -0.05, "servo"), (1.10, 0.0), (1.50, 1.25, "fall"), (1.58, 1.12, "out"), (1.70, 1.22, "fall"))
    add("hyaw", (0, 0), (0.15, -0.26, "out"), (0.62, 0), (1.10, 0), (1.50, 0.35, "fall"))
    c["ram"] = track(t, (0.3, 0), (0.7, 0.10, "fall"), (1.40, 0.10), (1.58, 0.24, "out"), (1.72, 0.20))
    c["vent"] = track(t, (0.62, 0), (0.70, 0.7, "out"), (0.85, 0.45), (1.42, 0.45), (1.48, 0.95, "out"), (1.66, 0.75, "fall"))
    c["glow"] = track(t, (0, 1), (0.03, 0.1, "out"), (0.09, 1.7), (0.16, 0.2), (0.24, 0.9), (0.34, 0.25), (0.62, 0.25),
                      (0.98, 1.3, "servo"), (1.10, 1.3), (1.16, 0.15, "out"), (1.42, 0.15), (1.50, 0.6), (1.58, 0.08), (1.66, 0.35), (1.80, 0.0))
    c["heat"] = track(t, (0, 0.15), (0.5, 0.05), (1.8, 0.0))
    return c


_FN = dict(idle=_idle, march=_march, attack=_attack, hit=_hit, death=_death)

# ---------------------------------------------------------------- pose solving

def rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def _leg(hip, foot_pos):
    """Two-bone IK in world space. Returns thigh and shin world rotations."""
    d = foot_pos - hip
    dist = min(np.linalg.norm(d), (THIGH + SHIN) * 0.9995)
    down = d / np.linalg.norm(d)
    # Knee points forward, square to the leg.
    fwd = np.array([1.0, 0, 0]) - down * down[0]
    fwd /= np.linalg.norm(fwd)
    side = np.cross(-down, fwd)
    a = math.acos(max(-1, min(1, dist / (2 * THIGH))))
    base = np.column_stack([fwd, side, -down])
    return base @ ry(-a), base @ ry(a)


def solve(c, extra=None):
    """Channels to {joint: (3x3 local rotation, local offset from rest)}."""
    extra = extra or {}
    I = np.eye(3)
    zero = np.zeros(3)
    out = {j: (I, zero) for j in JOINTS}
    R_pel = rz(c["pyaw"]) @ ry(c["ppitch"]) @ rx(c["proll"])
    P_pel = np.array(JOINTS["pelvis"][1]) + [c["px"], c["py"], c["pz"]]
    out["pelvis"] = (R_pel, np.array([c["px"], c["py"], c["pz"]]))
    R_ch = rz(c["cyaw"]) @ ry(c["cpitch"]) @ rx(c["croll"])
    out["chest"] = (R_ch, zero)
    # Gyro-stabilised head: its angles are in the unit's frame, so it stays
    # locked on target while the body moves underneath it.
    R_head = rz(c["hyaw"]) @ ry(c["hpitch"]) @ rx(c["hroll"])
    out["head"] = ((R_pel @ R_ch).T @ R_head, zero)
    for s, sign in (("r", -1), ("l", 1)):
        up = rx(sign * c["out_" + s]) @ ry(-c["s" + s])
        if s == "r":
            # The ram is aimed in the unit's frame, like the head, so the blow
            # travels straight down the lane whatever the torso is doing.
            fore = (R_pel @ R_ch).T @ rz(c["aim_yaw"]) @ ry(-c["aim"])
        else:
            fore = rx(sign * c["out_l"]) @ ry(-c["fl"])
        out["upper_arm_" + s] = (up, zero)
        out["forearm_" + s] = (up.T @ fore, zero)
        hip = P_pel + R_pel @ (np.array(JOINTS["thigh_" + s][1]) - JOINTS["pelvis"][1])
        # Rolls over the toe: the ankle rises as the heel lifts.
        p = c[s + "p"]
        toe = 0.24 if p > 0 else -0.14
        ankle = np.array([toe, 0, 0]) + ry(p) @ np.array([-toe, 0, ANKLE])
        pos = np.array([c[s + "x"], JOINTS["foot_" + s][1][1], c[s + "z"]]) + ankle
        R_th, R_sh = _leg(hip, pos)
        out["thigh_" + s] = (R_pel.T @ R_th, zero)
        out["shin_" + s] = (R_th.T @ R_sh, zero)
        out["foot_" + s] = (R_sh.T @ ry(p), zero)
    out["ram_r"] = (I, np.array([c["ram"], 0, 0]))
    out["vent_l"] = out["vent_r"] = (ry(0.95 * c["vent"]), zero)
    out["pauldron_r"] = (ry(extra.get("pauldron_tilt", 0)), np.array([0, 0, extra.get("pauldron", 0)]))
    out["aerial"] = (ry(extra.get("aerial", 0)) @ rx(extra.get("aerial_side", 0)), zero)
    out["skirt"] = (ry(extra.get("skirt", 0)), zero)
    return out


def world(pose):
    """Joint world transforms {joint: (R, position)}."""
    w = {}
    for j, (parent, rest) in JOINTS.items():
        R, off = pose[j]
        if parent is None:
            w[j] = (R, np.array(rest) + off)
        else:
            Rp, Pp = w[parent]
            w[j] = (Rp @ R, Pp + Rp @ (np.array(rest) - JOINTS[parent][1] + off))
    return w

# ---------------------------------------------------------------- follow-through

def _spring(drive, dt, freq, damp, gain, limit):
    """A mass on a spring, pushed by the acceleration of what carries it."""
    w = 2 * math.pi * freq
    x = v = 0.0
    out = []
    for a in drive:
        v += (-w * w * x - 2 * damp * w * v - gain * a) * dt
        x += v * dt
        out.append(limit * math.tanh(x / limit))
    return np.array(out)


@lru_cache(maxsize=None)
def bake(clip):
    """Returns (poses, channels) sampled at FPS, including the last frame."""
    length, loops, _ = CLIPS[clip]
    n = round(length * FPS)
    sub = 4
    dt = 1 / (FPS * sub)
    m = n * sub
    fn = _FN[clip]
    laps = 5 if clip in ("idle", "march") else 1
    mount = np.array([-0.30, 0.26, 1.72]) - JOINTS["chest"][1]
    pts, pitch = [], []
    for i in range(m + 1):
        W = world(solve(fn(i * dt if laps == 1 else (i % m) * dt)))
        R, P = W["chest"]
        pts.append(P + R @ mount)
        pitch.append(math.asin(max(-1, min(1, -R[2, 0]))))
    pts, pitch = np.array(pts), np.array(pitch)
    if laps > 1:
        pts, pitch = np.tile(pts[:-1], (laps, 1)), np.tile(pitch[:-1], laps)
    acc = np.gradient(np.gradient(pts, dt, axis=0), dt, axis=0)
    # Smooth over about 2 frames so hard stops kick the springs, not explode them.
    k = np.hanning(sub * 2 + 3)
    k /= k.sum()
    pad = len(k) // 2
    mode = "wrap" if laps > 1 else "edge"
    acc = np.stack([np.convolve(np.pad(acc[:, i], pad, mode=mode), k, "valid") for i in range(3)], 1)
    ex = {
        "aerial": _spring(acc[:, 0], dt, 3.6, 0.13, 3.0, 0.70),
        "aerial_side": -_spring(acc[:, 1], dt, 3.6, 0.13, 3.5, 0.45),
        "pauldron": _spring(acc[:, 2], dt, 5.5, 0.24, 2.0, 0.060),
        "pauldron_tilt": _spring(acc[:, 0], dt, 5.0, 0.22, 1.6, 0.22),
        "skirt": _spring(-acc[:, 0], dt, 3.2, 0.25, 1.5, 0.5),
    }
    start = len(acc) - m if laps > 1 else 0
    poses, chans = [], []
    for f in range(n + 1):
        t = f / FPS
        i = start + (f % n if laps > 1 else f) * sub
        # Attack and hit must land exactly back in the ready pose.
        fade = min(1.0, (length - t) / 0.22) if clip in ("attack", "hit") else 1.0
        if laps == 1 and f == 0:
            fade = 0.0
        e = {key: float(v[min(i, len(v) - 1)]) * fade for key, v in ex.items()}
        ch = fn(0.0 if (laps > 1 and f == n) else t)
        poses.append(solve(ch, e))
        chans.append({**ch, **e})
    return poses, chans


def sample(clip, t):
    """Channels at time t, follow-through included. Loops wrap, others hold."""
    _, chans = bake(clip)
    length, loops, _ = CLIPS[clip]
    f = (t % length if loops else min(max(t, 0), length)) * FPS
    i = min(int(f), len(chans) - 2)
    return blend(chans[i], chans[i + 1], f - i)


def blend(a, b, u):
    """Crossfade two sets of channels. Solve afterwards, so the legs stay solid."""
    return {k: a[k] + (b[k] - a[k]) * u for k in a}
