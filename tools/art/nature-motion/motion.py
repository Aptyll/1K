"""Motion for nature units: idle, move, attack, hit and death. This file has the shared maths and the two big units.

This file only does maths, so the same motion can go on any model that has these bones, whatever their
exact lengths. rig.py reads a model's bones, calls `bake`, and writes the clips to its armature.

How a clip is made:
1. Curves place the body, the four feet and the head. Every curve is a short list of (time, value) keys.
2. The legs are solved from the hip to the foot, so a planted foot stays where it is.
3. Tail and mane are springs that are dragged by the body, so follow-through is a result and not drawn by hand.

Axes are Blender's: metres, Z up, the model faces -Y and its left is +X. Angles are in degrees.
Positive pitch is nose down, positive yaw turns to the left, positive roll leans to the left.
"""

import math

from mathutils import Euler, Matrix, Vector

FPS = 30
SUBSTEPS = 8

# Which bone moves which. A model may parent them differently, because clips are written from final positions.
FOUR_LEGS = {
    "root": None, "hips": "root", "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck", "jaw": "head",
    "tail_1": "hips", "tail_2": "tail_1", "tail_3": "tail_2", "hand": "tail_3", "burr": "hand",
    "mane_1": "neck", "mane_2": "neck", "mane_3": "neck", "mane_4": "chest",
}
TWO_LEGS = {
    "root": None, "hips": "root", "chest": "hips", "head": "chest", "tail": "hips",
    **{f"{part}_{side}": f"{parent}_{side}" if parent != "chest" else parent
       for side in "LR" for part, parent in (("arm_upper", "chest"), ("arm_lower", "arm_upper"), ("blade", "arm_lower"))},
}
OPTIONAL = {"jaw", "hand", "burr", "mane_1", "mane_2", "mane_3", "mane_4"}


def plan(bones):
    """Which bone moves which, and the three bones of each leg, for a model with two or four legs."""
    four = "front_upper_L" in bones
    parents, legs = dict(FOUR_LEGS if four else TWO_LEGS), {}
    for leg, parent in (("front", "chest"), ("back", "hips")) if four else (("leg", "hips"),):
        for side in "LR":
            names = [f"{leg}_{part}_{side}" for part in ("upper", "lower", "foot")]
            legs[f"{leg}_{side}"] = names
            parents.update(zip(names, [parent] + names[:2]))
    return parents, legs


class Skeleton:
    """The rest pose of one model. `bones` gives (parent, start, end) for each name."""

    def __init__(self, bones):
        parents, self.legs = plan(bones)
        missing = set(parents) - set(bones) - OPTIONAL
        if missing:
            raise ValueError(f"the model has no bones called {', '.join(sorted(missing))}")
        self.bones = [b for b in parents if b in bones]
        # Clips are written for a chest this high. Other sizes are scaled to it and back.
        self.size = bones["chest"][1][2] / 1.5
        self.head = {b: Vector(bones[b][1]) / self.size for b in self.bones}
        self.tail = {b: Vector(bones[b][2]) / self.size for b in self.bones}
        # A model may be built in mid-step, with its head turned. Motion starts from an even stance, looking ahead.
        self.ball = {}
        for leg, (_, _, foot) in self.legs.items():
            left, right = (self.tail[foot[:-1] + side] for side in "LR")
            out = 1 if leg.endswith("L") else -1
            self.ball[leg] = Vector((out * (left.x - right.x) / 2, (left.y + right.y) / 2, (left.z + right.z) / 2))
        face = self.tail["head"] - self.head["head"]
        self.head_yaw = math.degrees(math.atan2(face.x, -face.y))
        # Mane leaves grow in different places on each model.
        self.parents = {b: bones[b][0] if b.startswith("mane") else parents[b] for b in self.bones}


SPRINGS = {  # bone: (stiffness, damping, how much of the body's own movement it ignores). A clip may bring its own.
    "tail": (260, 17, 0.4),
    "tail_1": (240, 18, 0.35),
    "tail_2": (190, 16, 0.45),
    "tail_3": (160, 14, 0.5),
    "mane_1": (300, 13, 0.6),
    "mane_2": (210, 10, 0.7),
    "mane_3": (210, 10, 0.7),
    "mane_4": (260, 12, 0.7),
}
SWING = {"tail": 0.7, "mane": 0.28}  # how far a tip may stray from its place, as a share of the bone's length


HEAD_UP = 0


# ------------------------------------------------------------------ curves
def curve(*keys, loop=None):
    """A smooth curve through (time, value) keys that never goes past them. `loop` is the period."""
    keys = sorted(keys)
    if loop:
        keys = [(keys[-1][0] - loop, keys[-1][1])] + keys + [(t + loop, v) for t, v in keys[:2]]
    n = len(keys)
    slopes = [(keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]) for i in range(n - 1)]
    tangents = [0.0] * n
    for i in range(1, n - 1):
        a, b = slopes[i - 1], slopes[i]
        tangents[i] = 0.0 if a * b <= 0 else 2 * a * b / (a + b)
    if loop:  # both ends lie one key outside the period, so give them the slope of the same key inside it
        tangents[0], tangents[-1] = tangents[-3], tangents[2]

    def at(t):
        if loop:
            t = keys[1][0] + (t - keys[1][0]) % loop
        if t <= keys[0][0]:
            return keys[0][1]
        for i in range(n - 1):
            (t0, v0), (t1, v1) = keys[i], keys[i + 1]
            if t <= t1:
                d = t1 - t0
                u = (t - t0) / d
                return (
                    v0 * (1 + 2 * u) * (1 - u) ** 2 + tangents[i] * d * u * (1 - u) ** 2
                    + v1 * u * u * (3 - 2 * u) + tangents[i + 1] * d * u * u * (u - 1)
                )
        return keys[-1][1]

    return at


def zero(_t):
    return 0.0


# ------------------------------------------------------------------ body and legs
def turn(pitch=0.0, yaw=0.0, roll=0.0):
    r = math.radians
    return Euler((r(pitch), r(roll), r(yaw)), "XYZ").to_matrix()


class Pose:
    """Where each bone starts, and how far it has turned from its rest direction."""

    def __init__(self, skeleton):
        self.skeleton = skeleton
        self.at = {"root": skeleton.head["root"].copy()}
        self.turned = {"root": Matrix.Identity(3)}

    def follow(self, bone, local=None):
        parent = self.skeleton.parents[bone]
        self.at[bone] = self.at[parent] + self.turned[parent] @ (self.skeleton.head[bone] - self.skeleton.head[parent])
        self.turned[bone] = self.turned[parent] @ local if local else self.turned[parent].copy()

    def aim(self, bone, start, end, side):
        """Points a bone at `end`, with its side direction kept near `side`."""
        rest = _frame(self.skeleton.tail[bone] - self.skeleton.head[bone], Vector((1, 0, 0)))
        self.at[bone] = start
        self.turned[bone] = _frame(end - start, side) @ rest.transposed()

    def swing(self, bone, start, end):
        """Points a bone at `end` by the shortest turn from its parent, so that it never twists."""
        carried = self.turned[self.skeleton.parents[bone]]
        rest = carried @ (self.skeleton.tail[bone] - self.skeleton.head[bone])
        self.at[bone] = start
        self.turned[bone] = rest.rotation_difference(end - start).to_matrix() @ carried


def _frame(along, side):
    y = along.normalized()
    z = side.cross(y).normalized()
    return Matrix((y.cross(z), y, z)).transposed()


def solve_leg(pose, leg, ball, heel_up, foot_yaw, splay, knee_up, report):
    upper, lower, foot = pose.skeleton.legs[leg]
    front = leg.startswith("front")
    head, tail = pose.skeleton.head, pose.skeleton.tail
    pose.follow(upper)
    hip = pose.at[upper]
    foot_turn = turn(heel_up, foot_yaw)
    ankle = ball + foot_turn @ (head[foot] - tail[foot])
    a, b = (head[lower] - head[upper]).length, (head[foot] - head[lower]).length
    reach = ankle - hip
    d = reach.length
    limit = (a + b) * 0.995
    if d > limit:
        report.append((leg, d / (a + b)))
        reach *= limit / d
        ankle, d = hip + reach, limit
    d = max(d, abs(a - b) * 1.05)
    body = pose.turned[pose.skeleton.parents[upper]]
    # Elbows point back and knees point forward, until a collapsing body pushes them out to the side.
    out = 1 if leg.endswith("L") else -1
    bend = body @ Vector((out * (0.18 + splay), (1 if front else -1) * (1 - 0.8 * splay), 0.8 * splay)) + Vector((0, 0, knee_up))
    axis = reach.normalized()
    bend = (bend - axis * bend.dot(axis)).normalized()
    along = (a * a - b * b + d * d) / (2 * d)
    knee = hip + axis * along + bend * math.sqrt(max(a * a - along * along, 0))
    pose.swing(upper, hip, knee)
    pose.swing(lower, knee, ankle)
    pose.at[foot], pose.turned[foot] = ankle, foot_turn


# ------------------------------------------------------------------ clips
class Clip:
    """What every clip gives. Times are for a model whose chest is 1.5 m high.

    body(t)     {bone: (pitch, yaw, roll)}, added to the model's own pose, plus "shift": (x, y, z) of the hips
    foot(leg, t)  (offset x, y, z of the ball from its rest place, heel_up, yaw)
    """

    loop = False
    springs = SPRINGS
    events = {}  # moments the game or the effects may want, by name
    fastest = 45  # degrees a bone may turn in one frame, which test_motion.py checks
    sizes = {}  # bone: a curve of its size, for something that is thrown away and grows back

    def foot(self, leg, t):
        return (0, 0, 0, 0, 0)

    def splay(self, t):
        """How far the knees are pushed out to the side, from 0 to 1."""
        return 0

    def knee_up(self, t):
        """How strongly the knees point at the sky, so that a body rolling over them does not push them into the ground."""
        return 0

    def wilt(self, t):
        """How limp the springs are, from 0 to 1."""
        return 0

    def clock(self, t):
        """The moment of the curves to show at time `t`."""
        return t


def channels(**curves):
    return lambda t: {k: tuple(c(t) for c in v) if isinstance(v, tuple) else v(t) for k, v in curves.items()}


class Move(Clip):
    """A heavy, rolling walk. The bend travels from the shoulders to the tail, and each front step lands with weight."""

    name, length, loop = "move", 1.0, True
    stride = 1.75  # metres walked in one loop. The game plays the clip by distance, so feet never slide.
    planted = 0.62
    lands = {"back_L": 0.0, "front_L": 0.25, "back_R": 0.5, "front_R": 0.75}

    def __init__(self):
        # Drops fast after a foot lands, rises slowly, and floats just before the next one.
        drop = ((0.0, 0.30), (0.09, -1.0), (0.30, 0.45), (0.42, 1.0))
        self.front = curve(*[(t + 0.25, v) for t, v in drop], loop=0.5)
        self.back = curve(*drop, loop=0.5)
        self.nod = curve(*[(t + 0.30, v) for t, v in drop], loop=0.5)
        k = 1 - self.planted
        half = self.stride * self.planted / 2
        self.swing_y = curve((0, half), (0.16 * k, half + 0.03), (0.78 * k, -half - 0.10), (k, -half))
        self.swing_z = curve((0, 0), (0.30 * k, 0.24), (0.62 * k, 0.34), (0.82 * k, 0.24), (k, 0))
        self.swing_heel = curve((0, 38), (0.25 * k, 52), (0.7 * k, 4), (0.86 * k, -14), (k, 0))
        self.roll_off = curve((0.72 * self.planted, 0), (self.planted, 38))

    def body(self, t):
        wave = lambda lag, amount: amount * math.sin(2 * math.pi * (t - lag))
        front, back = self.front(t), self.back(t)
        # The left front foot carries the body from 0.25 to 0.75, the left back foot from 0 to 0.5.
        lift = 0.115 * front - 0.06 * back
        pitch = -math.degrees(math.atan2(lift, 1.3))
        return {
            "shift": (wave(0.02, 0.09), 0.02 * back, -0.08 + 0.06 * back),
            "hips": (pitch + 2.0, wave(0.40, 11), wave(0.05, 6)),
            "spine": (1.5 * front, wave(0.92, 9), wave(0.12, 2)),
            "chest": (-2.0 * front, wave(0.92, 11), wave(0.22, 5)),
            "neck": (-3 - pitch * 0.6 - 4.5 * self.nod(t), wave(0.44, 9), wave(0.3, -4)),
            "head": (-5 - 5.5 * self.nod(t - 0.03), wave(0.44, 9), wave(0.34, -6)),
        }

    def foot(self, leg, t):
        p = (t - self.lands[leg]) % 1.0
        half = self.stride * self.planted / 2
        back = 0.07 if leg.startswith("front") else -0.02  # the front feet work a little further under the chest
        if p < self.planted:
            return (0, back - half + self.stride * p, 0, self.roll_off(p), 0)
        p -= self.planted
        out = 0.15 * math.sin(math.pi * p / (1 - self.planted)) * (1 if leg.endswith("L") else -1)
        return (out, back + self.swing_y(p), self.swing_z(p), self.swing_heel(p), 0)


class Trot(Move):
    """A quick, springy charge for lighter units. Opposite feet land together, and the body floats between steps."""

    stride, planted = 2.3, 0.44
    lands = {"back_L": 0.0, "front_R": 0.03, "back_R": 0.5, "front_L": 0.53}

    def __init__(self):
        super().__init__()
        # The front feet skim forward and reach, so the leg stays in sight below the horn.
        k = 1 - self.planted
        half = self.stride * self.planted / 2
        self.reach_y = curve((0, half), (0.14 * k, half + 0.03), (0.70 * k, -half - 0.22), (k, -half))
        self.reach_z = curve((0, 0), (0.35 * k, 0.20), (0.70 * k, 0.24), (k, 0))
        self.reach_heel = curve((0, 38), (0.25 * k, 30), (0.65 * k, -8), (0.86 * k, -18), (k, 0))

    def body(self, t):
        wave = lambda lag, amount: amount * math.sin(2 * math.pi * (t - lag))
        # The shoulders lead, and the hips rise and fall half a beat later.
        back, front = self.back(t - 0.10), self.back(t)
        pitch = -math.degrees(math.atan2(0.10 * (front - back), 1.3))
        return {
            "shift": (wave(0.02, 0.04), 0, -0.07 + 0.10 * back),
            "hips": (pitch + 3.0, wave(0.40, 9), wave(0.05, 4)),
            "spine": (3 * back, wave(0.14, 6), wave(0.12, 2)),
            "chest": (-2 * front, wave(0.18, 10), wave(0.5, 4)),
            # Nose down, as if it means to go through whatever is in the way.
            "neck": (3 - 3 * self.back(t - 0.09), wave(0.68, 8), wave(0.5, -3)),
            "head": (0 - 4 * self.back(t - 0.12), wave(0.68, 8), wave(0.55, -4)),
        }

    def foot(self, leg, t):
        p = (t - self.lands[leg]) % 1.0 - self.planted
        if leg.startswith("back"):
            return super().foot(leg, t)
        if p < 0:
            return (0, self.stride * (p + self.planted / 2), 0, self.roll_off(p + self.planted), 0)
        out = 0.10 * math.sin(math.pi * p / (1 - self.planted)) * (1 if leg.endswith("L") else -1)
        return (out, self.reach_y(p), self.reach_z(p), self.reach_heel(p), 0)


class Idle(Clip):
    """Slow breathing, a shift of weight from side to side, and one lazy look around."""

    name, length, loop = "idle", 3.0, True

    def body(self, t):
        w = 2 * math.pi / self.length
        breath, sway = math.sin(2 * w * t), math.sin(w * t)
        look = math.sin(w * t - 0.7)
        return {
            "shift": (0.05 * sway, 0.012 * breath, -0.03 + 0.012 * breath),
            "hips": (0, 2.5 * sway, 2.0 * sway),
            "spine": (-1.0 * breath, 0, 0),
            "chest": (-1.3 * breath, -2 * sway, -1.0 * sway),
            "neck": (-3 + 2.2 * math.sin(2 * w * t - 0.6), 4 * look, 0),
            "head": (-5 + 2.2 * math.sin(2 * w * t - 1.0), 6 * math.sin(w * t - 1.0), 3 * look),
        }


REST = Idle().body(0)


def from_rest(rest=REST, **curves):
    """Curves for a clip that starts from the idle pose. Values are added to it."""
    parts = {"jaw": curves["jaw"]} if "jaw" in curves else {}
    for name in rest:
        given = curves.get(name, (zero, zero, zero))
        parts[name] = tuple((lambda t, base=base, c=c: base + c(t)) for base, c in zip(rest[name], given))
    return channels(**parts)


class Attack(Clip):
    """Rocks back and coils, then throws its whole weight through the horns and hooks them up."""

    name, length, loop = "attack", 1.4, False
    strike = 0.50  # when the horns land
    bite = 0.08  # how long the body nearly stops as the horns land, so the hit has weight. The mane keeps flying.
    events = {"contact": strike, "slam": 0.64}

    def clock(self, t):
        """The curves pause at the strike, and catch up afterwards."""
        start, end = self.strike, self.strike + self.bite
        crept = 0.12 * self.bite
        if t <= start:
            return t
        if t <= end:
            return start + (t - start) * 0.12
        return start + crept + (t - end) * (self.length - start - crept) / (self.length - end)

    def __init__(self):
        c = curve
        self.body = from_rest(
            jaw=c((0, 0), (0.36, 4), (0.44, 4), (0.50, 22), (0.62, 26), (0.90, 6), (1.1, 0)),
            shift=(
                c((0, 0), (0.36, -0.06), (0.52, 0.03), (0.9, 0.03), (1.2, 0)),
                c((0, 0), (0.08, -0.05), (0.34, 0.38), (0.43, 0.42), (0.50, -0.58), (0.57, -0.74), (0.72, -0.68), (1.02, 0.07), (1.24, 0)),
                c((0, 0), (0.10, 0.03), (0.34, -0.22), (0.43, -0.26), (0.50, -0.04), (0.62, -0.10), (0.78, -0.05), (1.02, -0.07), (1.2, 0.015), (1.4, 0)),
            ),
            hips=(
                c((0, 0), (0.34, -5), (0.43, -7), (0.50, -8), (0.60, -3), (0.68, -1), (0.98, 3), (1.18, -1), (1.4, 0)),
                c((0, 0), (0.36, -7), (0.43, -8), (0.52, 5), (0.80, 3), (1.15, 0)),
                c((0, 0), (0.38, -4), (0.52, 3), (0.9, 0)),
            ),
            spine=(
                c((0, 0), (0.36, 6), (0.43, 7), (0.50, -3), (0.62, 2), (0.95, 3), (1.2, -1), (1.4, 0)),
                c((0, 0), (0.38, -6), (0.43, -7), (0.53, 5), (0.95, 0)),
                zero,
            ),
            chest=(
                c((0, 0), (0.36, 7), (0.43, 8), (0.50, -2), (0.62, 3), (0.80, 4), (1.1, -1), (1.4, 0)),
                c((0, 0), (0.38, -6), (0.43, -7), (0.53, 6), (0.95, 0)),
                c((0, 0), (0.38, -4), (0.53, 6), (0.95, 0)),
            ),
            neck=(
                c((0, 0), (0.10, -5), (0.37, 9), (0.44, 11), (0.50, 5), (0.60, -24), (0.74, -20), (1.02, 6), (1.22, -2), (1.4, 0)),
                c((0, 0), (0.38, 8), (0.43, 9), (0.54, -5), (0.95, 0)),
                c((0, 0), (0.40, -6), (0.56, 9), (0.95, 0)),
            ),
            head=(
                c((0, 0), (0.12, -6), (0.38, 12), (0.45, 14), (0.51, 4), (0.62, -28), (0.78, -24), (1.06, 8), (1.26, -2), (1.4, 0)),
                c((0, 0), (0.40, 6), (0.55, -5), (0.95, 0)),
                c((0, 0), (0.42, -6), (0.58, 10), (0.98, 0)),
            ),
        )
        # Front feet: thrown forward in the strike, slam down just after the horns land, then step back one at a time.
        self.front = {}
        for leg, far, late, back in (("front_L", -0.84, 0.0, 0.80), ("front_R", -0.64, 0.03, 0.98)):
            self.front[leg] = (
                c((0.41 + late, 0), (0.54 + late, far), (back, far), (back + 0.17, 0)),
                c((0.41 + late, 0), (0.48 + late, 0.34), (0.51 + late, 0.30), (0.565 + late, 0), (back, 0), (back + 0.09, 0.17), (back + 0.17, 0)),
                c((0.30, 0), (0.41 + late, 24), (0.48 + late, 30), (0.53 + late, -18), (0.565 + late, 0), (back - 0.06, 0), (back + 0.05, 30), (back + 0.17, 0)),
            )
        # Back feet push from the ball and never leave the ground.
        self.heel = c((0.40, 0), (0.50, 40), (0.72, 34), (0.98, 0))

    def foot(self, leg, t):
        if leg in self.front:
            y, z, heel = self.front[leg]
            return (0, y(t), z(t), heel(t), 0)
        return (0, 0, 0, self.heel(t), 0)


class Sweep(Attack):
    """The same coil and lunge, wound up to one side. The horns cut a wide arc across the lane, one joint after another."""

    def __init__(self):
        super().__init__()
        c = curve
        hook = self.body
        yaw = {
            "hips": c((0, 0), (0.36, -13), (0.42, -14), (0.50, 3), (0.58, 14), (0.78, 11), (1.16, -1), (1.4, 0)),
            "spine": c((0, 0), (0.36, -9), (0.43, -10), (0.51, 2), (0.59, 10), (0.80, 7), (1.18, -1), (1.4, 0)),
            "chest": c((0, 0), (0.37, -11), (0.43, -12), (0.51, 0), (0.60, 12), (0.80, 9), (1.18, -1), (1.4, 0)),
            "neck": c((0, 0), (0.08, 4), (0.38, -15), (0.44, -17), (0.52, 0), (0.61, 18), (0.82, 13), (1.20, -2), (1.4, 0)),
            "head": c((0, 0), (0.10, 5), (0.39, -15), (0.45, -18), (0.53, 2), (0.63, 22), (0.84, 14), (1.22, -3), (1.4, 0)),
        }
        roll = {
            "hips": c((0, 0), (0.38, 6), (0.52, -4), (0.62, -8), (1.1, 0)),
            "chest": c((0, 0), (0.38, 6), (0.53, -5), (0.64, -9), (1.1, 0)),
            "head": c((0, 0), (0.40, 12), (0.52, 0), (0.64, -14), (1.1, 0)),
        }
        # Horns stay low and level through the arc, and only lift at its end.
        level = {"neck": 0.8, "head": 0.8}
        rise = c((0.44, 0), (0.60, 0.07), (0.84, 0.06), (1.10, 0))
        self.wide = c((0.41, 0), (0.54, 0.14), (0.80, 0.14), (0.97, 0))

        def body(t):
            pose = hook(t)
            for bone in yaw:
                pitch = pose[bone][0]
                rest = REST[bone]
                if bone in level and pitch < rest[0]:
                    pitch = rest[0] + (pitch - rest[0]) * level[bone]
                pose[bone] = (pitch, rest[1] + yaw[bone](t), rest[2] + (roll[bone](t) if bone in roll else 0))
            x, y, z = pose["shift"]
            pose["shift"] = (x, y, z + rise(t))
            return pose

        self.body = body

    def foot(self, leg, t):
        x, y, z, heel_up, yaw = super().foot(leg, t)
        # The near foot lands wide, so the swinging head has room.
        return (x + self.wide(t) if leg == "front_L" else x, y, z, heel_up, yaw)


class Shove(Attack):
    """The head stays down, and the whole body goes through the forehead and neck shield: it sinks onto its back legs,
    then drives forward until one back leg is stretched straight behind it.
    """

    def __init__(self):
        super().__init__()
        hook, c = self.body, curve
        self.drive = c((0, 0), (0.08, -0.05), (0.28, 0.56), (0.40, 0.62), (0.50, -0.58), (0.58, -0.86), (0.74, -0.80), (1.04, 0.06), (1.24, 0))
        self.sink = c((0, 0), (0.08, 0.05), (0.28, -0.39), (0.40, -0.42), (0.50, -0.10), (0.62, -0.15), (0.78, -0.10), (1.02, -0.07), (1.2, 0.015), (1.4, 0))
        self.rear = c((0, 0), (0.28, -3), (0.40, -4), (0.50, 2), (0.62, 5), (0.80, 3), (1.18, -1), (1.4, 0))
        # The right back foot steps up under the body during the coil and pushes. The left one stays and stretches.
        self.step_y = c((0.12, 0), (0.30, -0.34), (0.86, -0.34), (1.06, 0))
        self.step_z = c((0.12, 0), (0.21, 0.16), (0.30, 0), (0.86, 0), (0.96, 0.14), (1.06, 0))

        def body(t):
            pose = hook(t)
            for bone, kept in (("neck", 0.35), ("head", 0.3), ("chest", 0.9)):
                pitch, yaw, roll = pose[bone]
                rest = REST[bone][0]
                pose[bone] = (rest + (pitch - rest) * (kept if pitch < rest or bone != "chest" else 0.7), yaw, roll)
            pose["hips"] = (REST["hips"][0] + self.rear(t), *pose["hips"][1:])
            pose["shift"] = (pose["shift"][0], REST["shift"][1] + self.drive(t), REST["shift"][2] + self.sink(t))
            return pose

        self.body = body

    def foot(self, leg, t):
        x, y, z, heel_up, yaw = super().foot(leg, t)
        if leg == "back_R":
            return (x, self.step_y(t), self.step_z(t), 0.5 * heel_up, yaw)
        return (x, y * 1.25, z, heel_up, yaw)


class Hit(Clip):
    """A shove from the front: gone in two frames, then the legs catch it and the neck swings back last."""

    name, length, loop = "hit", 0.6, False

    def __init__(self):
        c = curve
        self.body = from_rest(
            jaw=c((0, 0), (0.09, 18), (0.40, 0)),
            shift=(
                c((0, 0), (0.07, -0.07), (0.30, 0.02), (0.5, 0)),
                c((0, 0), (0.07, 0.24), (0.13, 0.27), (0.36, -0.05), (0.56, 0)),
                c((0, 0), (0.08, -0.08), (0.16, -0.12), (0.36, 0.02), (0.56, 0)),
            ),
            hips=(c((0, 0), (0.07, -4), (0.32, 2), (0.56, 0)), c((0, 0), (0.08, 6), (0.36, -1), (0.56, 0)), c((0, 0), (0.08, -5), (0.36, 1), (0.56, 0))),
            spine=(c((0, 0), (0.08, 6), (0.36, -1), (0.56, 0)), c((0, 0), (0.08, 5), (0.36, -1), (0.56, 0)), zero),
            chest=(c((0, 0), (0.07, -7), (0.34, 3), (0.56, 0)), c((0, 0), (0.09, 6), (0.38, -1), (0.56, 0)), c((0, 0), (0.09, -5), (0.38, 1), (0.56, 0))),
            neck=(c((0, 0), (0.09, -20), (0.36, 7), (0.6, 0)), c((0, 0), (0.09, 10), (0.38, -3), (0.6, 0)), zero),
            head=(c((0, 0), (0.05, 8), (0.13, -22), (0.40, 8), (0.6, 0)), c((0, 0), (0.11, 12), (0.40, -4), (0.6, 0)), c((0, 0), (0.11, -12), (0.40, 3), (0.6, 0))),
        )


class Death(Clip):
    """Rears from the last blow, the front legs give way, the chest hits the ground, then the hips follow and it wilts."""

    name, length, loop = "death", 1.9, False
    events = {"chest_lands": 0.60, "hips_land": 0.88}

    def __init__(self):
        c = curve
        self.body = from_rest(
            jaw=c((0, 0), (0.16, 26), (0.56, 14), (0.64, 2), (0.9, 6), (1.9, 12)),
            shift=(
                c((0, 0), (0.16, -0.05), (0.60, 0.04), (0.92, 0.14), (1.9, 0.15)),
                c((0, 0), (0.10, 0.16), (0.22, 0.19), (0.58, -0.20), (0.90, -0.34), (1.1, -0.36), (1.9, -0.36)),
                c((0, 0), (0.18, -0.04), (0.42, -0.03), (0.60, -0.26), (0.66, -0.24), (0.88, -0.72), (0.97, -0.64), (1.08, -0.72), (1.9, -0.74)),
            ),
            hips=(
                c((0, 0), (0.16, -6), (0.30, -5), (0.56, 27), (0.64, 23), (0.88, 3), (0.97, 5), (1.08, 2), (1.9, 2)),
                c((0, 0), (0.2, 4), (0.6, -5), (0.92, -11), (1.9, -12)),
                c((0, 0), (0.20, -4), (0.58, 7), (0.90, 25), (1.0, 20), (1.12, 23), (1.9, 24)),
            ),
            spine=(c((0, 0), (0.16, -5), (0.56, 4), (0.9, 1), (1.9, 2)), c((0, 0), (0.6, -4), (1.0, -8)), zero),
            chest=(c((0, 0), (0.16, -7), (0.56, 2), (0.9, 1), (1.9, 2)), c((0, 0), (0.6, -4), (1.0, -8)), c((0, 0), (0.56, 0), (0.95, -5))),
            neck=(
                c((0, 0), (0.18, -22), (0.34, -18), (0.56, -16), (0.66, -2), (0.76, -8), (0.94, 5), (1.9, 7)),
                c((0, 0), (0.2, 6), (0.6, -6), (1.0, -12)),
                c((0, 0), (0.7, 0), (1.05, 8)),
            ),
            head=(
                c((0, 0), (0.06, 8), (0.22, -22), (0.38, -18), (0.57, -20), (0.68, 6), (0.78, -4), (0.96, 6), (1.9, 8)),
                c((0, 0), (0.2, 8), (0.6, -6), (1.0, -10)),
                c((0, 0), (0.7, 0), (1.10, 14)),
            ),
        )
        # The front feet fold back under the falling chest and slide out in front. The back feet slide out sideways.
        self.feet = {
            "front_L": (c((0.40, 0), (0.66, 0.16), (0.95, 0.24)), c((0.28, 0), (0.50, 0.26), (0.72, -0.22), (0.95, -0.34)), c((0.28, 0), (0.40, 0.07), (0.54, 0.02), (0.9, 0.03)), c((0.26, 0), (0.50, 55), (0.70, 6), (1.0, 0)), c((0.5, 0), (0.95, 22))),
            "front_R": (c((0.44, 0), (0.70, -0.14), (0.95, -0.20)), c((0.32, 0), (0.54, 0.30), (0.78, -0.02), (0.98, -0.10)), c((0.32, 0), (0.44, 0.07), (0.58, 0.02), (0.9, 0.05)), c((0.30, 0), (0.54, 60), (0.76, 20), (1.0, 10)), c((0.5, 0), (0.95, -28))),
            "back_L": (c((0.62, 0), (0.92, 0.26)), c((0.62, 0), (0.92, -0.16), (1.1, -0.20)), c((0.62, 0), (0.74, 0.04), (0.92, 0.02)), c((0.55, 0), (0.72, 24), (0.95, 0)), c((0.62, 0), (0.92, 30))),
            "back_R": (c((0.66, 0), (0.95, -0.24)), c((0.66, 0), (0.95, 0.10), (1.1, 0.13)), c((0.66, 0), (0.78, 0.05), (0.95, 0.03)), c((0.55, 0), (0.74, 26), (0.98, 6)), c((0.66, 0), (0.95, -34))),
        }
        self.wilt = c((0.5, 0), (1.5, 1))
        self.splay = c((0.36, 0), (0.86, 1))

    def foot(self, leg, t):
        return tuple(f(t) for f in self.feet[leg])


class Topple(Death):
    """For the giant: the chest drops between front feet that slide apart, then the hips roll over and the weight settles to one side."""

    def __init__(self):
        super().__init__()
        c, fall = curve, self.body
        sink = c((0.70, 0), (0.94, -0.17), (1.02, -0.12), (1.14, -0.17), (1.9, -0.18))
        lean = c((0.62, 0), (0.96, 18), (1.04, 14), (1.18, 18), (1.9, 19))
        level = c((0.70, 0), (0.98, -7), (1.9, -8))  # keeps the chest where it landed while the hips sink on

        def body(t):
            pose = fall(t)
            x, y, z = pose["shift"]
            pitch, yaw, roll = pose["hips"]
            return pose | {"shift": (x + 0.006 * lean(t), y, z + sink(t)), "hips": (pitch + level(t), yaw, roll + lean(t))}

        self.body = body
        self.knee_up = c((0.6, 0), (0.95, 0.8), (1.25, 1.2))
        self.feet = self.feet | {
            "front_L": (c((0.36, 0), (0.66, 0.46), (0.95, 0.58)), c((0.36, 0), (0.62, -0.30), (0.95, -0.46)), c((0.34, 0), (0.46, 0.08), (0.60, 0.02), (0.9, 0.02)), c((0.30, 0), (0.50, 30), (0.70, 4), (1.0, 0)), c((0.4, 0), (0.95, 34))),
            "front_R": (c((0.40, 0), (0.70, -0.42), (0.95, -0.52)), c((0.40, 0), (0.66, -0.16), (0.98, -0.26)), c((0.38, 0), (0.50, 0.08), (0.64, 0.02), (0.9, 0.03)), c((0.34, 0), (0.54, 34), (0.74, 10), (1.0, 6)), c((0.4, 0), (0.95, -38))),
            "back_L": (c((0.58, 0), (0.94, 0.75)), c((0.62, 0), (0.94, -0.30), (1.1, -0.34)), c((0.62, 0), (0.76, 0.05), (0.94, 0.02)), c((0.55, 0), (0.72, 24), (0.95, 0)), c((0.62, 0), (0.94, 48))),
            "back_R": (c((0.66, 0), (0.97, -0.40), (1.1, -0.44)), c((0.66, 0), (0.97, 0.30), (1.1, 0.34)), c((0.66, 0), (0.80, 0.06), (0.97, 0.03)), c((0.55, 0), (0.74, 26), (0.98, 10)), c((0.66, 0), (0.97, -50))),
        }


CLIPS = {}


def use(clips, head_up=0):
    """Picks the clips baked after this call, and how many degrees to hold the head up so that low horns clear the ground."""
    global HEAD_UP
    HEAD_UP = head_up
    CLIPS.clear()
    CLIPS.update({clip.name: clip for clip in clips})


# ------------------------------------------------------------------ baking
def _body_pose(skeleton, clip, t, report):
    pose = Pose(skeleton)
    values = clip.body(t)
    legs = {bone for names in skeleton.legs.values() for bone in names}
    for bone in skeleton.bones:
        if bone == "root" or bone in legs or skeleton.parents[bone] not in pose.turned or bone in clip.springs:
            continue
        pitch, yaw, roll = values.get(bone, (0, 0, 0)) if bone != "jaw" else (values.get("jaw", 0), 0, 0)
        if bone in ("neck", "head"):
            pitch -= HEAD_UP * (1.2 if clip.name == "death" else 0.5)
        if bone == "head":
            yaw -= skeleton.head_yaw
        pose.follow(bone, turn(pitch, yaw, roll))
        if bone == "hips":
            pose.at[bone] = pose.at[bone] + Vector(values["shift"])
    for leg in skeleton.legs:
        x, y, z, heel_up, yaw = clip.foot(leg, t)
        solve_leg(pose, leg, skeleton.ball[leg] + Vector((x, y, z)), heel_up, yaw, clip.splay(t), clip.knee_up(t), report)
    return pose, values


class Springs:
    def __init__(self):
        self.tip, self.speed, self.base = {}, {}, {}

    def step(self, pose, values, springs, dt, wilt):
        """Moves each spring on, then the bones that hang from them. Values given for a spring move the place it returns to."""
        for bone in pose.skeleton.bones:
            if bone in pose.turned:
                continue
            if bone not in springs:
                pose.follow(bone, turn(*values.get(bone, (0, 0, 0))))
                continue
            stiffness, damping, loose = springs[bone]
            parent = pose.skeleton.parents[bone]
            pose.follow(bone)
            start, rest = pose.at[bone], pose.skeleton.tail[bone] - pose.skeleton.head[bone]
            goal = start + pose.turned[parent] @ turn(*values.get(bone, (0, 0, 0))) @ rest
            if wilt:
                stiffness *= 1 - 0.8 * wilt
            if bone not in self.tip:
                self.tip[bone], self.speed[bone], self.base[bone] = goal.copy(), Vector((0, 0, 0)), goal.copy()
            goal_speed = (goal - self.base[bone]) / dt
            self.base[bone] = goal.copy()
            tip, speed = self.tip[bone], self.speed[bone]
            force = (goal - tip) * stiffness - (speed - goal_speed * (1 - loose)) * damping - Vector((0, 0, 9.8 * wilt))
            if bone.startswith("tail"):  # a tail swings sideways more easily than it bends up and down
                force.z = force.z * 1.8 - (speed.z - goal_speed.z) * damping
            speed = speed + force * dt
            tip = tip + speed * dt
            if tip.z < 0.1:  # the ground
                tip.z, speed.z = 0.1, max(speed.z, 0) * 0.2
            reach = SWING[bone[:4]] * (1 + 1.5 * wilt) * rest.length
            away = goal + (tip - goal) * min(1, reach / max((tip - goal).length, 1e-6))
            kept = start + (away - start).normalized() * rest.length
            self.speed[bone] = speed + (kept - tip) / dt * 0.5
            self.tip[bone] = kept
            pose.aim(bone, start, kept, pose.turned[parent] @ Vector((1, 0, 0)))


def seconds(name, skeleton, t=None):
    """How long a clip lasts on this model, or when its moment `t` falls. Always a whole number of frames."""
    clip = CLIPS[name]
    length = round(clip.length * math.sqrt(skeleton.size) * FPS) / FPS
    return length if t is None else length * t / clip.length


def describe(skeleton):
    """What the game needs to know to play the clips in step with the match."""
    march = CLIPS["move"]
    steps = {f"step_{leg.lower()}": t * march.length for leg, t in march.lands.items()}
    return {
        "fps": FPS,
        "stride": round(march.stride * skeleton.size, 3),
        "clips": {
            name: {
                "length": round(seconds(name, skeleton), 3),
                "loops": clip.loop,
                "events": {event: round(seconds(name, skeleton, t), 3) for event, t in (steps if name == "move" else clip.events).items()},
            }
            for name, clip in CLIPS.items()
        },
    }


def bake(name, skeleton):
    """Returns (frames, report). A frame maps each bone to where it starts and how far it has turned.

    A model twice the size moves twice as far in 1.4 times the time, which is how weight looks.

    The report lists the moments when a leg could not reach its foot, as (leg, how far it had to stretch).
    """
    clip = CLIPS[name]()
    size = skeleton.size
    count = round(seconds(name, skeleton) * FPS)
    dt = clip.length / (count * SUBSTEPS)
    report, frames, springs = [], [], Springs()
    # Springs need a run-up: loops repeat until they settle, and other clips start from a settled idle pose.
    lead = 6 * count if clip.loop else round(1 / (dt * SUBSTEPS))
    for i in range(-lead * SUBSTEPS, count * SUBSTEPS + 1):
        t = i * dt
        t = t % clip.length if clip.loop else max(t, 0)
        pose, values = _body_pose(skeleton, clip, clip.clock(t), report if i >= 0 else [])
        springs.step(pose, values, clip.springs, dt, clip.wilt(t))
        if i >= 0 and i % SUBSTEPS == 0:
            frames.append({bone: (pose.at[bone] * size, pose.turned[bone]) for bone in skeleton.bones})
    return frames, report
