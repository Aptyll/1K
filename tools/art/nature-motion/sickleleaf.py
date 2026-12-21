"""Motion for the sickleleaf, nature's runner: a two-legged hunter with two long blades.

It runs as an arrow, head low in front and blades swept back. To strike it winds the blades further back,
leaps in, and swings both round in wide arcs that cross in front of its head.
"""

import math

from motion import Clip, curve, from_rest, zero

SIDES = (("_L", 1), ("_R", -1))


def blades(left, right=None):
    """Arm and blade curves for both sides. `left` maps a bone to (pitch, yaw, roll), and the right side mirrors it."""
    right = right or left
    mirror = lambda f: lambda t: -f(t)
    out = {bone + "_L": keys for bone, keys in left.items()}
    return out | {bone + "_R": (pitch, mirror(yaw), mirror(roll)) for bone, (pitch, yaw, roll) in right.items()}


class Idle(Clip):
    """Never quite still: light on its feet, blades opening and closing, with quick looks to each side."""

    name, length, loop = "idle", 3.4, True

    def __init__(self):
        self.look = curve((0.0, 0), (0.7, 0), (0.86, 17), (1.5, 15), (1.66, -3), (2.1, -4), (2.26, -19), (2.9, -17), (3.1, 0), loop=self.length)

    def body(self, t):
        w = 2 * math.pi / self.length
        breath, sway = math.sin(3 * w * t), math.sin(w * t)
        look = self.look(t)
        out = {
            "shift": (0.07 * sway, 0, -0.14 + 0.03 * breath),
            "hips": (2, 3 * sway, 3 * sway),
            "chest": (1 + 1.5 * breath, -3 * sway + 0.25 * self.look(t - 0.05), -2 * sway),
            "head": (2 - 1.5 * breath, 0.75 * look, 0.3 * look),
        }
        for side, s in SIDES:
            open_ = math.sin(3 * w * t - 0.7 - 0.5 * s)
            out["arm_upper" + side] = (1.5 * open_, -2 * s * open_, 0)
            out["blade" + side] = (2 * open_, -4 * s * open_, 0)
        return out


REST = Idle().body(0)


class Run(Clip):
    """Long low steps with a moment in the air after each. The hips and shoulders turn against each other."""

    name, length, loop = "move", 0.68, True
    fastest = 70  # a sprint swings the legs faster than the bigger units ever do
    stride, planted = 4.7, 0.30
    lands = {"leg_L": 0.0, "leg_R": 0.5}

    def __init__(self):
        self.rise = curve((0.0, 0.04), (0.13, -0.25), (0.38, 0.17), loop=0.5)
        k = 1 - self.planted
        half = self.stride * self.planted / 2
        self.swing_y = curve((0, half), (0.14 * k, half + 0.14), (0.76 * k, -half - 0.24), (k, -half))
        self.swing_z = curve((0, 0), (0.30 * k, 0.15), (0.62 * k, 0.17), (0.85 * k, 0.10), (k, 0))
        self.swing_heel = curve((0, 38), (0.22 * k, 50), (0.65 * k, 10), (0.86 * k, -10), (k, 0))
        self.roll_off = curve((0.4 * self.planted, 0), (self.planted, 38))

    def body(self, t):
        u = t / self.length
        wave = lambda lag, amount: amount * math.cos(2 * math.pi * (u - lag))
        rise = self.rise(u) / 0.17
        out = {
            "shift": (wave(0.13, 0.05), 0, -0.16 + self.rise(u)),
            "hips": (5 - 1.5 * rise, wave(0.0, -11), wave(0.13, 4)),
            "chest": (5 + 2.5 * self.rise(u - 0.06) / 0.17, wave(0.03, 20), wave(0.16, -5)),
            # The head holds still and low, aimed at the prey.
            "head": (-3 - 1.5 * rise, wave(0.03, -9), wave(0.16, 1)),
        }
        late = lambda lag, amount: amount * self.rise(u - lag) / 0.17
        for side, s in SIDES:
            # The blades trail stiffly, held high enough to show the planted foot. They must never beat up and
            # down, or it looks like a bird, so they cancel most of the body's rocking.
            out["blade" + side] = (9 - 2.5 * self.rise(u) / 0.17, 5 * s + wave(0.14, -5), 0)
        out["tail"] = (late(0.12, 5), wave(0.2, 14), 0)
        return out

    def foot(self, leg, t):
        p = (t / self.length - self.lands[leg]) % 1.0
        half = self.stride * self.planted / 2
        tuck = -0.10 if leg.endswith("L") else 0.10
        if p < self.planted:
            return (tuck, self.stride * p - half, 0, self.roll_off(p), 0)
        p -= self.planted
        return (tuck, self.swing_y(p), self.swing_z(p), self.swing_heel(p), 0)


class Cut(Clip):
    """Both blades swing out and round until they cross. The left one is a frame ahead and passes over the right."""

    name, length = "attack", 1.28
    strike = 1.28 * 11 / 26  # the blades cross on frame 11 of the 26 that this model gets
    events = {"contact": strike}

    def __init__(self):
        c = curve

        def arm(late, over):
            """`over` lifts this blade above the other where they cross."""
            k = lambda *keys: c(*[(time + late if 0 < time < 1.2 else time, value) for time, value in keys])
            return {
                "arm_upper": (k((0, 0), (0.30, -8), (0.54, 6), (0.72, 4), (1.02, 0)), k((0, 0), (0.28, 16), (0.35, 13), (0.52, -34), (0.62, -40), (0.98, 0)), zero),
                "arm_lower": (zero, k((0, 0), (0.30, 10), (0.36, 7), (0.53, -30), (0.64, -34), (0.76, -30), (1.04, 0)), zero),
                "blade": (
                    k((0, 0), (0.32, 10), (0.42, 6), (0.54, over), (0.70, over), (1.08, 3), (1.28, 0)),
                    k((0, 0), (0.30, 14), (0.36, 6), (0.44, -40), (0.56, -122), (0.64, -138), (0.72, -132), (0.98, -12), (1.10, 6), (1.28, 0)),
                    zero,
                ),
            }

        self.body = from_rest(
            rest=REST,
            shift=(
                zero,
                c((0, 0), (0.30, 0.34), (0.38, 0.36), (0.54, -0.86), (0.66, -0.92), (0.98, 0.05), (1.18, 0)),
                c((0, 0), (0.08, 0.03), (0.30, -0.26), (0.38, -0.28), (0.46, 0.10), (0.58, -0.22), (0.70, -0.16), (0.98, -0.05), (1.12, 0.02), (1.28, 0)),
            ),
            hips=(c((0, 0), (0.32, -7), (0.38, -8), (0.54, 6), (0.70, 4), (1.05, 0)), c((0, 0), (0.34, 8), (0.55, -6), (1.0, 0)), zero),
            chest=(
                c((0, 0), (0.32, -12), (0.39, -13), (0.55, 7), (0.68, 5), (1.0, -3), (1.28, 0)),
                c((0, 0), (0.34, 10), (0.55, -8), (1.0, 0)),
                zero,
            ),
            head=(c((0, 0), (0.32, 12), (0.40, 12), (0.56, -14), (0.70, -10), (1.05, 3), (1.28, 0)), c((0, 0), (0.34, -14), (0.55, 10), (1.0, 0)), zero),
            tail=(c((0, 0), (0.36, 14), (0.58, -16), (1.0, 5), (1.28, 0)), zero, zero),
        )
        arms = blades(arm(-0.015, 17), arm(0.02, 4))
        torso = self.body

        def body(t):
            pose = torso(t)
            for bone, keys in arms.items():
                pose[bone] = tuple(rest + f(t) for rest, f in zip(pose.get(bone) or REST.get(bone, (0, 0, 0)), keys))
            return pose

        self.body = body
        # The right foot leaps in and lands with the cut, then springs back. The left foot pushes and drags its toes.
        self.leap_y = c((0.36, 0), (0.54, -1.25), (0.80, -1.25), (0.98, 0))
        self.leap_z = c((0.36, 0), (0.45, 0.34), (0.54, 0), (0.80, 0), (0.89, 0.26), (0.98, 0))
        self.push = c((0.34, 0), (0.50, 46), (0.74, 40), (1.0, 0))

    def foot(self, leg, t):
        if leg.endswith("R"):
            return (0, self.leap_y(t), self.leap_z(t), 0, 0)
        return (0, 0, 0, self.push(t), 0)


class Hit(Clip):
    """Light enough to be knocked back whole. The blades fly open to catch its balance."""

    name, length = "hit", 0.55

    def __init__(self):
        c = curve
        self.body = from_rest(
            rest=REST,
            shift=(zero, c((0, 0), (0.07, 0.30), (0.14, 0.34), (0.36, -0.05), (0.52, 0)), c((0, 0), (0.08, -0.08), (0.16, -0.14), (0.36, 0.03), (0.52, 0))),
            hips=(c((0, 0), (0.08, -7), (0.34, 2), (0.52, 0)), c((0, 0), (0.09, 8), (0.36, -1), (0.52, 0)), zero),
            chest=(c((0, 0), (0.08, -14), (0.34, 5), (0.55, 0)), c((0, 0), (0.09, 8), (0.36, -1), (0.52, 0)), zero),
            head=(c((0, 0), (0.05, 8), (0.13, -20), (0.36, 7), (0.55, 0)), c((0, 0), (0.11, 12), (0.38, -3), (0.55, 0)), zero),
        )
        torso = self.body
        fling = blades({"blade": (c((0, 0), (0.12, -8), (0.38, 3), (0.55, 0)), c((0, 0), (0.12, -30), (0.38, 6), (0.55, 0)), zero)})
        self.body = lambda t: torso(t) | {bone: tuple(rest + f(t) for rest, f in zip(REST[bone], keys)) for bone, keys in fling.items()}


class Death(Clip):
    """Knocked upright, then its knees fold, it pitches onto its chest, and the blades clatter down on both sides."""

    name, length = "death", 1.7
    events = {"chest_lands": 0.72}

    def __init__(self):
        c = curve
        self.body = from_rest(
            rest=REST,
            shift=(
                c((0, 0), (0.7, 0.10), (1.7, 0.12)),
                c((0, 0), (0.12, 0.32), (0.24, 0.34), (0.72, -0.24), (1.7, -0.28)),
                c((0, 0), (0.16, 0.02), (0.44, -0.40), (0.72, -0.98), (0.80, -0.92), (0.90, -0.98), (1.7, -1.0)),
            ),
            hips=(c((0, 0), (0.14, -10), (0.40, -4), (0.72, 10), (1.7, 11)), c((0, 0), (0.7, -12), (1.7, -14)), c((0, 0), (0.4, 0), (0.80, 12), (1.7, 13))),
            chest=(c((0, 0), (0.14, -18), (0.30, -14), (0.72, 16), (0.81, 11), (0.92, 15), (1.7, 16)), c((0, 0), (0.12, 10), (0.7, -8)), zero),
            head=(c((0, 0), (0.05, 8), (0.18, -24), (0.36, -16), (0.70, -30), (0.82, -28), (1.7, -28)), c((0, 0), (0.7, 0), (1.0, -16)), c((0, 0), (0.7, 0), (1.0, 16))),
        )
        torso = self.body
        drop = lambda late, down: {
            "arm_upper": (zero, c((0, 0), (0.16, -20), (0.50, -14), (0.90 + late, -16)), zero),
            "blade": (
                c((0, 0), (0.16, -10), (0.52, -14), (0.86 + late, down), (0.94 + late, 0.8 * down), (1.03 + late, 0.98 * down), (1.7, down)),
                c((0, 0), (0.16, -26), (0.52, -10), (0.90 + late, -12), (1.7, -13)),
                zero,
            ),
        }
        arms = blades(drop(0, -25), drop(0.07, -46))
        self.body = lambda t: torso(t) | {b: tuple(rest + f(t) for rest, f in zip(REST.get(b, (0, 0, 0)), keys)) for b, keys in arms.items()}
        self.fold = c((0.24, 0), (0.80, 1))

    def splay(self, t):
        return 0.8 * self.fold(t)

    def wilt(self, t):
        return self.fold(t)

    def foot(self, leg, t):
        out = 1 if leg.endswith("L") else -1
        fold = self.fold(t)
        return (0.22 * out * fold, (0.15 - 0.35 * out) * fold, 0, 0, 18 * out * fold)


CLIPS = (Idle, Run, Cut, Hit, Death)
