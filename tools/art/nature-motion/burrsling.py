"""Motion for the burrsling, nature's shooter: a small animal under a tail much too big for it.

It bounds along with the heavy tail bobbing late, and throws by whipping the tail over its head,
one joint after another from the root to the tip. The burr leaves the tail, and a new one swells up.
"""

import math

from motion import Clip, Death, Hit, curve, from_rest, zero

# The tail is muscle, not hair: stiff enough to aim with, loose enough to arrive late.
TAIL = {"tail_1": (700, 30, 0.35), "tail_2": (560, 25, 0.4), "tail_3": (460, 21, 0.45)}


class Idle(Clip):
    """Quick breaths under a tail that sways slowly like a cat's, with the burr drawing a flat circle."""

    name, length, loop = "idle", 4.6, True
    springs = TAIL

    def body(self, t):
        w = 2 * math.pi / self.length
        breath, sway = math.sin(3 * w * t), math.sin(w * t)
        tail = lambda lag, pitch, yaw: (pitch * math.sin(2 * w * t - lag), 0, yaw * math.sin(w * t - lag))
        return {
            "shift": (0.05 * sway, 0, -0.10 + 0.025 * breath),
            "hips": (0, 3 * sway, 2 * sway),
            "spine": (-1.5 * breath, 0, 0),
            "chest": (1 - 1.5 * breath, -3 * sway, -2 * sway),
            "neck": (-2 + 2 * math.sin(3 * w * t - 0.6), -5 * math.sin(w * t - 0.5), 0),
            "head": (-2 + 2 * math.sin(3 * w * t - 1.0), -9 * math.sin(w * t - 0.8), 3 * sway),
            "tail_1": tail(0.3, 2, 4),
            "tail_2": tail(0.8, 3, 5),
            "tail_3": tail(1.3, 3, 6),
            "hand": tail(1.8, 4, 6),
        }


REST = Idle().body(0)


class Bound(Clip):
    """Both back feet push, it floats, both front feet catch, and the back folds up for the next leap."""

    name, length, loop = "move", 1.0, True
    springs = {"tail_1": (600, 40, 0.9), "tail_2": (480, 36, 0.9), "tail_3": (400, 32, 0.9)}  # the burr's weight evens out the leaps
    stride, planted = 4.4, 0.28
    lands = {"back_L": 0.0, "back_R": 0.07, "front_R": 0.47, "front_L": 0.54}

    def __init__(self):
        c = lambda *keys: curve(*keys, loop=1.0)
        self.rise = c((0.14, -0.30), (0.38, 0.26), (0.62, -0.26), (0.86, 0.12))
        self.pitch = c((0.05, 4), (0.28, -13), (0.50, 6), (0.70, 13), (0.90, 6))
        self.fold = c((0.02, 1.0), (0.36, -0.7), (0.60, -0.1), (0.92, 1.0))
        k = 1 - self.planted
        half = self.stride * self.planted / 2
        self.swing_y = curve((0, half), (0.18 * k, half + 0.08), (0.80 * k, -half - 0.10), (k, -half))
        self.swing_z = curve((0, 0), (0.28 * k, 0.42), (0.60 * k, 0.50), (0.85 * k, 0.24), (k, 0))
        self.swing_heel = curve((0, 42), (0.25 * k, 60), (0.7 * k, 6), (0.88 * k, -16), (k, 0))
        self.roll_off = curve((0.5 * self.planted, 0), (self.planted, 42))

    def body(self, t):
        wave = lambda lag, amount: amount * math.sin(2 * math.pi * (t - lag))
        pitch, fold = self.pitch(t), self.fold(t)
        bob = lambda lag, amount: (amount * -self.rise(t - lag) / 0.3, wave(lag, 5), 0)
        return {
            "shift": (0, 0.10 * fold, -0.12 + self.rise(t)),
            "hips": (pitch - 9 * fold, wave(0.1, 5), wave(0.05, 3)),
            "spine": (9 * fold, wave(0.2, -5), 0),
            "chest": (9 * fold, wave(0.25, -5), wave(0.3, 3)),
            # The head stays level while the body rocks under it.
            "neck": (-2 - 0.6 * pitch - 4 * fold, wave(0.3, 4), 0),
            "head": (-2 - 0.3 * pitch - 4 * fold, wave(0.35, 4), 0),
            "tail_1": bob(0.06, 1),
            "tail_2": bob(0.12, 1.5),
            "tail_3": bob(0.18, 2),
            "hand": bob(0.24, 5),
        }

    def foot(self, leg, t):
        p = (t - self.lands[leg]) % 1.0
        half = self.stride * self.planted / 2
        out = 1 if leg.endswith("L") else -1
        tuck = -0.42 * out  # a running animal brings its feet in under its body
        if p < self.planted:
            return (tuck, self.stride * p - half, 0, self.roll_off(p), 0)
        p -= self.planted
        return (tuck, self.swing_y(p), self.swing_z(p), self.swing_heel(p), 0)


class Throw(Clip):
    """Sinks back and cocks the tail, then braces its front legs and lets the whip run out over its head."""

    name, length = "attack", 2.1
    springs = {"tail_1": (2600, 80, 0.2), "tail_2": (2200, 70, 0.2), "tail_3": (1800, 62, 0.2)}
    strike = 2.1 * 14 / 36  # the burr leaves on frame 14 of the 36 that this model gets
    events = {"contact": strike}

    def __init__(self):
        c = curve
        self.body = from_rest(
            rest=REST,
            shift=(
                c((0, 0), (0.6, 0.05), (0.9, 0), (2.0, 0)),
                c((0, 0), (0.10, -0.06), (0.46, 0.36), (0.58, 0.40), (0.82, -0.16), (0.96, -0.30), (1.30, 0.10), (1.65, -0.02), (2.0, 0)),
                c((0, 0), (0.12, 0.06), (0.44, -0.30), (0.58, -0.34), (0.82, 0.05), (0.94, 0.12), (1.20, -0.12), (1.5, 0.03), (1.9, 0)),
            ),
            hips=(
                c((0, 0), (0.46, -9), (0.58, -11), (0.84, 6), (0.98, 13), (1.28, -4), (1.6, 1), (2.0, 0)),
                c((0, 0), (0.48, -8), (0.58, -9), (0.82, 1), (0.94, 5), (1.3, 0)),
                zero,
            ),
            spine=(c((0, 0), (0.48, -5), (0.60, -6), (0.86, 7), (1.3, -2), (1.8, 0)), zero, zero),
            chest=(c((0, 0), (0.48, -4), (0.60, -5), (0.88, 6), (1.3, -2), (1.8, 0)), c((0, 0), (0.55, 4), (0.86, -3), (1.3, 0)), zero),
            neck=(c((0, 0), (0.55, 8), (0.70, 10), (0.86, -8), (1.05, -12), (1.4, 3), (1.9, 0)), c((0, 0), (0.55, 5), (0.9, -2), (1.4, 0)), zero),
            head=(c((0, 0), (0.12, -6), (0.55, 8), (0.72, 10), (0.90, -8), (1.08, -14), (1.45, 4), (1.9, 0)), c((0, 0), (0.55, 5), (0.9, -2), (1.4, 0)), zero),
            # Each joint starts and stops a little after the one below it.
            tail_1=(c((0, 0), (0.14, 3), (0.46, -10), (0.56, -12), (0.82, 4), (0.96, 9), (1.26, -5), (1.56, 2), (2.0, 0)), zero, zero),
            tail_2=(c((0, 0), (0.18, 3), (0.50, -10), (0.60, -12), (0.84, 4), (1.00, 13), (1.32, -6), (1.62, 2), (2.0, 0)), zero, zero),
            tail_3=(c((0, 0), (0.22, 3), (0.54, -11), (0.64, -14), (0.86, 5), (1.04, 18), (1.38, -7), (1.68, 3), (2.05, 0)), zero, zero),
            hand=(c((0, 0), (0.24, 4), (0.56, -11), (0.67, -18), (0.88, 8), (1.08, 26), (1.42, -7), (1.72, 4), (2.08, 0)), zero, zero),
        )
        # The kick of the throw lifts the back feet for a moment. The front feet never move.
        self.hop = c((0.80, 0), (0.92, 0.22), (1.06, 0))
        self.heel = c((0.64, 0), (0.82, 34), (0.94, 40), (1.08, 0))
        gone = self.strike + 0.03
        self.sizes = {"burr": c((self.strike, 1), (gone, 0), (1.20, 0), (1.62, 1.14), (1.80, 0.95), (2.0, 1))}

    def foot(self, leg, t):
        return (0, 0, 0, 0, 0) if leg.startswith("front") else (0, 0, self.hop(t), self.heel(t), 0)


class Recoil(Hit):
    springs = TAIL


class Fall(Death):
    """The legs give way like the big units' do, and the tail comes down last, on its side."""

    springs = TAIL

    def __init__(self):
        super().__init__()
        c, fall = curve, self.body
        self.tail = {
            "tail_1": (c((0.2, 0), (0.5, 5), (1.0, -34), (1.10, -30), (1.9, -32)), c((0.3, 0), (1.0, 20), (1.9, 24)), zero),
            "tail_2": (c((0.2, 0), (0.55, 6), (1.05, -56), (1.18, -50), (1.9, -54)), c((0.4, 0), (1.1, 14)), zero),
            "tail_3": (c((0.2, 0), (0.6, 6), (1.15, -44), (1.28, -38), (1.9, -42)), c((0.4, 0), (1.2, 10)), zero),
            "hand": (c((0.6, 0), (1.25, -34), (1.40, -26), (1.9, -30)), zero, zero),
        }
        self.sizes = {"burr": c((0.9, 1), (1.9, 0.72))}
        self.body = lambda t: fall(t) | {bone: tuple(f(t) for f in keys) for bone, keys in self.tail.items()}

    def foot(self, leg, t):
        x, y, z, heel_up, yaw = super().foot(leg, t)
        return (0.8 * x, 0.8 * y, z, heel_up, yaw)  # shorter legs slide less far


CLIPS = (Idle, Bound, Throw, Recoil, Fall)
