"""Builds Meridian, the robot giant: a walking long-range cannon.

    python tools/art/robot-giant.py [out.glb] [--blend piece.blend]

The idea is a compass. A long needle, the cannon, floats over a broken ring and pivots on the amber heart.
From above it reads as a ring with an arrow through it, and from the side as one long barrel.
Needs `pip install bpy==5.3.1`. The model stands on Z = 0 and faces -Y.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

SLOT = "robot-giant"
HEIGHT = 5.4
MATERIALS = {  # base colour, roughness, metallic, glow
    "pearl": ("#EAE7EF", 0.30, 0.0, 0),
    "graphite": ("#23242F", 0.42, 0.3, 0),
    "steel": ("#6E7086", 0.35, 0.5, 0),
    "amber": ("#FFA12B", 0.40, 0.0, 1.6),
    "violet": ("#8A78F0", 0.40, 0.0, 1.8),
}
V = Vector


def linear(color):
    c = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


class Model:
    """One mesh, one material slot per colour. `side` mirrors parts across the body."""

    def __init__(self):
        self.verts, self.faces, self.slots = [], [], []
        self.names = list(MATERIALS)
        self.stack = [Matrix.Identity(4)]

    def add(self, verts, faces, mats):
        m = self.stack[-1]
        flip = m.to_3x3().determinant() < 0
        base = len(self.verts)
        self.verts += [m @ V(v) for v in verts]
        self.faces += [tuple(base + i for i in (f[::-1] if flip else f)) for f in faces]
        self.slots += [self.names.index(x) for x in ([mats] * len(faces) if isinstance(mats, str) else mats)]

    def build(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.verts, [], self.faces)
        for n in self.names:
            me.materials.append(bpy.data.materials[n])
        me.polygons.foreach_set("material_index", self.slots)
        me.validate()
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(42))
        return bpy.data.objects.new(name, me)


def profile(points):
    """Smooth curve through (t, value) pairs that never overshoots them."""

    def f(t):
        for (a, x), (b, y) in zip(points, points[1:]):
            if t <= b:
                k = max(0, (t - a) / (b - a))
                return x + (y - x) * (k * k * (3 - 2 * k) * 0.6 + k * 0.4)
        return points[-1][1]

    return f


def axes(p0, p1, front):
    """Origin, length direction, front direction and side direction of a part."""
    p0, p1 = V(p0), V(p1)
    z = (p1 - p0).normalized()
    y = V(front)
    y = (y - z * y.dot(z)).normalized()
    return p0, p1 - p0, y, y.cross(z)


def spindle(m, p0, p1, width, depth, mat, front=(0, -1, 0), n=12, rings=7, box=2.4, bow=0.0):
    """Closed rounded limb. width and depth are (t, half size) lists; bow pushes the middle forwards."""
    o, d, y, x = axes(p0, p1, front)
    w, h = profile(width), profile(depth)
    verts = []
    for i in range(rings):
        t = i / (rings - 1)
        for k in range(n):
            a = 2 * math.pi * (k + 0.5) / n
            c, s = math.cos(a), math.sin(a)
            r = (abs(c) ** box + abs(s) ** box) ** (-1 / box)
            verts.append(o + d * t + x * (c * r * w(t)) + y * (s * r * h(t) + bow * math.sin(math.pi * t)))
    faces = [
        (i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k)
        for i in range(rings - 1)
        for k in range(n)
    ]
    faces += [tuple(range(n))[::-1], tuple(range((rings - 1) * n, rings * n))]
    m.add(verts, [f[::-1] for f in faces], mat)


def sheet(m, fn, thick, nu, nv, mat="pearl", under="graphite", out=1, edge=0.55):
    """Curved shell with real thickness: a softly rounded face, a rim that catches light, a dark underside."""

    def point(u, v):
        e = 1e-3
        a = fn(min(u + e, 1), v) - fn(max(u - e, 0), v)
        b = fn(u, min(v + e, 1)) - fn(u, max(v - e, 0))
        q = a.cross(b)
        return fn(u, v), (q.normalized() * out if q.length > 1e-12 else V((0, 0, 0)))

    def spread(i, n):  # rows gather near the rim, where the roundness is
        return 0.5 - 0.5 * math.cos(math.pi * i / n) if n > 2 else i / n

    top, low = [], []
    for i in range(nu + 1):
        for j in range(nv + 1):
            rim = i in (0, nu) or j in (0, nv)
            u, v = spread(i, nu), spread(j, nv)
            p, q = point(min(max(u, 0.004), 0.996), min(max(v, 0.004), 0.996))
            top.append(p + q * (thick * (edge if rim else 1)))
            low.append(p)
    w = nv + 1
    faces, mats = [], []
    for i in range(nu):
        for j in range(nv):
            q = (i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1)
            faces += [q, tuple(len(top) + k for k in q[::-1])]
            mats += [mat, under]
    loop = [i * w for i in range(nu)] + [nu * w + j for j in range(nv)]
    loop += [i * w + nv for i in range(nu, 0, -1)] + [j for j in range(nv, 0, -1)]
    for a, b in zip(loop, loop[1:] + loop[:1]):
        faces.append((b, a, len(top) + a, len(top) + b))
        mats.append(mat)
    if out < 0:
        faces = [f[::-1] for f in faces]
    m.add(top + low, faces, mats)


def wrap(m, p0, p1, radius, angle, thick=0.07, front=(0, -1, 0), nu=8, nv=8, flat=1.0, bow=0.0, mat="pearl", turn=0.0):
    """Shell wrapped round a limb. radius and angle (degrees each way) are (t, value) lists; angle 0 makes a tip."""
    o, d, y, x = axes(p0, p1, front)
    r, a = profile(radius), profile(angle)

    def fn(u, v):
        q = math.radians(turn + (2 * u - 1) * a(v))
        return o + d * v + x * (math.sin(q) * r(v)) + y * (math.cos(q) * r(v) * flat + bow * math.sin(math.pi * v))

    sheet(m, fn, thick, nu, nv, mat, out=-1)


def ball(m, at, r, mat, n=12, rings=7, squash=(1, 1, 1)):
    at = V(at)
    verts = [at + V((0, 0, r * squash[2]))]
    for i in range(1, rings):
        t = math.pi * i / rings
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append(at + V((math.sin(t) * math.cos(a) * r * squash[0], math.sin(t) * math.sin(a) * r * squash[1], math.cos(t) * r * squash[2])))
    verts.append(at - V((0, 0, r * squash[2])))
    faces = [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
    for i in range(rings - 2):
        for k in range(n):
            a, b = 1 + i * n, 1 + (i + 1) * n
            faces.append((a + k, b + k, b + (k + 1) % n, a + (k + 1) % n))
    e, a = len(verts) - 1, 1 + (rings - 2) * n
    faces += [(e, a + (k + 1) % n, a + k) for k in range(n)]
    m.add(verts, faces, mat)


def hoop(m, p0, p1, r0, r1, mat, n=16, box=2.4, flat=1.0, front=(0, 0, 1)):
    """Open collar from p0 to p1, outer half size r0, inner r1."""
    o, d, y, x = axes(p0, p1, front)
    verts = []
    for t, r in ((0, r0 * 0.93), (0.25, r0), (0.75, r0), (1, r0 * 0.93), (1, r1), (0, r1)):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5) / n
            c, s = math.cos(a), math.sin(a)
            q = (abs(c) ** box + abs(s) ** box) ** (-1 / box) * r
            verts.append(o + d * t + x * (c * q) + y * (s * q * flat))
    faces = [(i * n + k, ((i + 1) % 6) * n + k, ((i + 1) % 6) * n + (k + 1) % n, i * n + (k + 1) % n) for i in range(6) for k in range(n)]
    m.add(verts, faces, mat)


# ---------------------------------------------------------------- Meridian
HEART = V((0, 0.02, 3.86))


def leg(m, hip, knee, ankle, toe):
    hip, knee, ankle, toe = V(hip), V(knee), V(ankle), V(toe)
    ahead = V((toe.x, toe.y, 0)).normalized()
    ball(m, hip, 0.34, "graphite")
    spindle(m, hip, knee, [(0, 0.24), (0.4, 0.34), (1, 0.22)], [(0, 0.26), (0.4, 0.38), (1, 0.24)], "graphite")
    wrap(m, hip.lerp(knee, -0.10), hip.lerp(knee, 0.94), [(0, 0.30), (0.42, 0.50), (1, 0.30)], [(0, 40), (0.35, 118), (0.8, 92), (1, 22)],
         0.09, ahead, 10, 8)
    # knee: a dark hinge under a pearl cop
    side = ahead.cross(V((0, 0, 1)))
    spindle(m, knee - side * 0.36, knee + side * 0.36, [(0, 0.17), (0.5, 0.23), (1, 0.17)], [(0, 0.17), (0.5, 0.23), (1, 0.17)], "steel", rings=5, box=2)
    wrap(m, knee + V((0, 0, 0.34)) + ahead * 0.02, knee + V((0, 0, -0.30)) + ahead * 0.08, [(0, 0.16), (0.5, 0.33), (1, 0.18)], [(0, 25), (0.45, 82), (1, 12)], 0.07, ahead, 6, 6)
    # shin: flares towards the foot, so the giant stands on real weight
    spindle(m, knee, ankle, [(0, 0.20), (0.4, 0.28), (1, 0.24)], [(0, 0.22), (0.4, 0.32), (1, 0.26)], "graphite")
    wrap(m, knee.lerp(ankle, 0.10), knee.lerp(ankle, 1.04), [(0, 0.28), (0.45, 0.47), (1, 0.50)], [(0, 30), (0.3, 112), (0.8, 124), (1, 70)], 0.10, ahead, 10, 8)
    wrap(m, knee.lerp(ankle, 0.0), knee.lerp(ankle, 0.80), [(0, 0.26), (0.4, 0.46), (1, 0.24)], [(0, 8), (0.4, 48), (1, 6)], 0.08, -ahead, 6, 6)
    # foot: broad dark sole, two pearl toes and a heel
    base = V((ankle.x, ankle.y, 0))
    spindle(m, base - ahead * 0.62 + V((0, 0, 0.13)), base + ahead * 0.98 + V((0, 0, 0.11)), [(0, 0.26), (0.5, 0.48), (1, 0.40)], [(0, 0.12), (0.5, 0.13), (1, 0.09)], "graphite", (0, 0, 1), rings=6, box=4)
    ball(m, ankle, 0.27, "graphite", 10, 6)
    for s in (-1, 1):
        a = base + side * 0.25 * s
        wrap(m, a + ahead * 0.08 + V((0, 0, 0.18)), a + side * 0.10 * s + ahead * 1.16 + V((0, 0, 0.10)), [(0, 0.22), (0.45, 0.27), (1, 0.10)], [(0, 70), (0.5, 96), (1, 80)], 0.09, (0, 0, 1), 6, 6, 1.1)
    wrap(m, base - ahead * 0.10 + V((0, 0, 0.20)), base - ahead * 0.86 + V((0, 0, 0.10)), [(0, 0.28), (0.5, 0.32), (1, 0.12)], [(0, 60), (0.5, 96), (1, 80)], 0.08, (0, 0, 1), 6, 5)


def arm(m, shoulder, elbow, wrist, out):
    shoulder, elbow, wrist, out = V(shoulder), V(elbow), V(wrist), V(out)
    ball(m, shoulder, 0.30, "graphite")
    spindle(m, shoulder, elbow, [(0, 0.19), (0.5, 0.25), (1, 0.18)], [(0, 0.19), (0.5, 0.25), (1, 0.18)], "graphite", rings=5)
    ball(m, elbow, 0.25, "steel", 10, 6)
    spindle(m, elbow, wrist, [(0, 0.18), (0.6, 0.26), (1, 0.20)], [(0, 0.18), (0.6, 0.26), (1, 0.20)], "graphite", rings=5)
    # heavy forearm shell with its point running back past the elbow
    wrap(m, elbow.lerp(wrist, -0.42), elbow.lerp(wrist, 1.02), [(0, 0.20), (0.5, 0.44), (1, 0.42)], [(0, 6), (0.35, 84), (0.8, 128), (1, 100)], 0.10, out, 10, 9)
    # hand: a palm and three broad fingers
    d = (wrist - elbow).normalized()
    inn = -out
    spindle(m, wrist - d * 0.05, wrist + d * 0.42, [(0, 0.20), (0.5, 0.29), (1, 0.24)], [(0, 0.15), (0.5, 0.19), (1, 0.15)], "graphite", out, 10, 4, 3)
    x = out.cross(d).normalized()
    for k in (-1, 0, 1):
        a = wrist + d * 0.38 + x * 0.19 * k
        b = a + d * 0.30 + out * 0.03
        spindle(m, a, b, [(0, 0.085), (1, 0.085)], [(0, 0.10), (1, 0.09)], "pearl", out, 8, 3, 3)
        spindle(m, b, b + d * 0.18 + inn * 0.24, [(0, 0.08), (1, 0.05)], [(0, 0.09), (1, 0.05)], "graphite", out, 8, 3, 3)
    a = wrist + d * 0.14 + x * 0.26
    spindle(m, a, a + d * 0.26 + inn * 0.20 + x * 0.05, [(0, 0.09), (1, 0.06)], [(0, 0.10), (1, 0.06)], "pearl", out, 8, 3, 3)


def torso(m):
    spindle(m, (0, 0.06, 1.92), (0, 0.04, 2.62), [(0, 0.42), (0.35, 0.56), (1, 0.32)], [(0, 0.30), (0.35, 0.40), (1, 0.28)], "graphite", box=3)
    wrap(m, (0, -0.10, 2.50), (0, -0.08, 1.52), [(0, 0.34), (0.5, 0.42), (1, 0.16)], [(0, 60), (0.4, 62), (1, 4)], 0.08, nu=8, nv=6)
    for s in (-1, 1):
        wrap(m, (s * 0.20, 0.05, 2.46), (s * 0.44, 0.05, 1.62), [(0, 0.34), (0.5, 0.44), (1, 0.30)], [(0, 40), (0.5, 48), (1, 6)], 0.07, (s, 0.1, 0), 6, 6)
    # chest: dark core opening like a cup under the heart
    spindle(m, (0, 0.06, 2.48), (0, 0.06, 3.52), [(0, 0.34), (0.55, 0.74), (1, 0.80)], [(0, 0.28), (0.55, 0.54), (1, 0.60)], "graphite", n=16, box=2.6)
    # broad chest shells: two in front meeting in a keel line, two at the back
    for s in (-1, 1):
        def front(u, v, s=s):
            a = math.radians(5 + (92 - 22 * v) * u)
            r = profile([(0, 0.52), (0.5, 0.94), (1, 1.06)])(v)
            z = 2.44 + 1.30 * v + 0.16 * u * v - 0.22 * u * (1 - v) * -1
            return V((s * math.sin(a) * r * 1.06, 0.06 - math.cos(a) * r * 0.86 - 0.10 * v, z))
        sheet(m, front, 0.10, 8, 8, out=-s)

        def back(u, v, s=s):
            a = math.radians(6 + 70 * u)
            r = profile([(0, 0.48), (0.5, 0.86), (1, 0.98)])(v)
            return V((s * math.sin(a) * r, 0.06 + math.cos(a) * r * 0.84, 2.50 + 1.10 * v))
        sheet(m, back, 0.09, 7, 6, out=s)


def shoulders(m):
    """Large calm shells that slope away from the heart: the widest pearl areas on the body."""
    def f(u, v):
        a = math.radians(-34 + 128 * v)
        b = (2 * u - 1) * (1 - 0.30 * abs(2 * v - 1) ** 3)
        r = (1 - 0.16 * b * b)
        return V((1.26 + math.sin(a) * 0.62 * r, 0.02 + b * 0.70, 3.32 + math.cos(a) * 0.56 * r - 0.10 * b * b))
    sheet(m, f, 0.11, 9, 9, out=-1)

    def low(u, v):
        a = math.radians(58 + 62 * v)
        b = (2 * u - 1) * (1 - 0.35 * v * v)
        return V((1.24 + math.sin(a) * 0.55, 0.02 + b * 0.54, 3.24 + math.cos(a) * 0.62 - 0.06 * b * b))
    sheet(m, low, 0.08, 7, 5, out=-1)


def head(m):
    """Low in front of the ring, chin out: always in view from the side."""
    o = V((0, -1.18, 3.72))
    spindle(m, (0, -0.55, 3.42), o + V((0, 0.12, -0.05)), [(0, 0.24), (1, 0.18)], [(0, 0.24), (1, 0.18)], "graphite", rings=4)
    spindle(m, o + V((0, 0.34, 0.02)), o + V((0, -0.36, -0.04)), [(0, 0.20), (0.5, 0.30), (1, 0.19)], [(0, 0.20), (0.5, 0.27), (1, 0.18)], "graphite", (0, 0, 1), 12, 6, 2.6)
    # hood: long, sweeping back to a point
    wrap(m, o + V((0, -0.50, 0.02)), o + V((0, 0.74, 0.26)), [(0, 0.20), (0.35, 0.34), (1, 0.14)], [(0, 74), (0.4, 104), (1, 10)], 0.07, (0, 0, 1), 8, 8)
    wrap(m, o + V((0, -0.30, 0.02)), o + V((0, -0.20, -0.42)), [(0, 0.25), (0.6, 0.24), (1, 0.12)], [(0, 74), (0.6, 78), (1, 20)], 0.06, (0, -1, 0), 6, 4)
    # one wide eye that wraps to the flanks, so it shows from the side
    def eye(u, v):
        a = math.radians(-82 + 164 * u)
        return o + V((math.sin(a) * 0.30, -0.10 - math.cos(a) * 0.32, 0.02 + 0.10 * (v - 0.5)))
    sheet(m, eye, 0.03, 8, 2, "amber", "graphite", out=1)


def ring(m):
    """The dial: four broad arcs with clear gaps, open at the front, lying nearly flat so it shows from above."""
    tilt = Matrix.Translation(HEART + V((0, 0.10, 0.36))) @ Matrix.Rotation(math.radians(-8), 4, "X")
    m.stack.append(m.stack[-1] @ tilt)
    for a0, a1, w in ((-52, 28, 0.50), (38, 84, 0.46), (96, 142, 0.46), (152, 232, 0.50)):
        def arc(u, v, a0=a0, a1=a1, w=w):
            a = math.radians(a0 + (a1 - a0) * u)
            k = w * (0.30 + 0.70 * math.sin(math.pi * min(max(u, 0.0), 1.0)) ** 0.6)
            q = 2 * v - 1
            r = 1.92 + q * k / 2
            return V((math.cos(a) * r, math.sin(a) * r, -0.07 * q * q))
        sheet(m, arc, 0.10, 12, 4, out=1)

        def light(u, v, a0=a0, a1=a1):
            a = math.radians(a0 + 7 + (a1 - a0 - 14) * u)
            r = 1.575 + 0.085 * v
            return V((math.cos(a) * r, math.sin(a) * r, -0.02))
        sheet(m, light, 0.05, 10, 2, "violet", "violet", out=1)
    m.stack.pop()


def cannon(m):
    """The needle: long, tapering, thick enough to read at play size."""
    m.stack.append(m.stack[-1] @ Matrix.Translation((0, 0, 4.86)) @ Matrix.Rotation(math.radians(-3), 4, "X"))
    up, down = (0, 0, 1), (0, 0, -1)
    spindle(m, (0, 1.75, 0), (0, -3.55, 0), [(0, 0.16), (0.2, 0.30), (0.5, 0.24), (1, 0.15)], [(0, 0.16), (0.2, 0.27), (0.5, 0.22), (1, 0.14)], "graphite", up, 10, 9, 3)
    # breech and long top shell
    wrap(m, (0, 2.30, 0.02), (0, -2.05, 0.0), [(0, 0.12), (0.34, 0.50), (0.6, 0.41), (1, 0.24)], [(0, 14), (0.3, 104), (0.7, 92), (1, 34)], 0.10, up, 10, 12)
    wrap(m, (0, 1.75, -0.02), (0, -1.45, -0.02), [(0, 0.14), (0.4, 0.43), (1, 0.24)], [(0, 14), (0.4, 62), (1, 12)], 0.08, down, 8, 8)
    # charge line along both flanks
    for s in (-1, 1):
        def line(u, v, s=s):
            y = -1.05 - 2.10 * u
            return V((s * (0.255 - 0.075 * u), y, -0.055 + 0.11 * v))
        sheet(m, line, 0.05, 6, 2, "violet", "violet", out=-s)
    # accelerator collars, closer together towards the muzzle
    for y, r in ((-1.98, 0.37), (-2.62, 0.34), (-3.12, 0.31)):
        hoop(m, (0, y + 0.13, 0), (0, y - 0.13, 0), r, r - 0.13, "pearl", 14)
    # open muzzle: two jaws that point the way
    for f in (up, down):
        wrap(m, (0, -3.24, 0), (0, -4.02, 0), [(0, 0.24), (0.5, 0.31), (1, 0.20)], [(0, 40), (0.45, 68), (1, 26)], 0.08, f, 6, 6)
    ball(m, (0, -3.58, 0), 0.15, "violet", 10, 6)
    m.stack.pop()
    # yoke: two dark horns that rise from the chest and carry the needle over the heart
    for s in (-1, 1):
        spindle(m, (s * 0.62, 0.52, 3.40), (s * 0.30, 0.34, 4.80), [(0, 0.15), (0.5, 0.14), (1, 0.10)], [(0, 0.20), (0.5, 0.17), (1, 0.11)], "graphite", (0, 1, 0), 8, 6, 3, 0.22)


def meridian():
    m = Model()
    leg(m, (-0.52, 0.00, 2.02), (-0.80, -0.46, 1.32), (-0.92, -0.30, 0.34), (-0.16, -1, 0))
    leg(m, (0.52, 0.06, 2.02), (0.84, 0.16, 1.26), (1.02, 0.62, 0.34), (0.26, -1, 0))
    torso(m)
    ball(m, HEART, 0.60, "amber", 18, 11)
    for s in (1, -1):
        m.stack.append(Matrix.Diagonal((s, 1, 1, 1)))
        shoulders(m)
        m.stack.pop()
    arm(m, (-1.36, 0.02, 3.22), (-1.74, 0.34, 2.42), (-1.66, -0.40, 1.92), (-1, 0, 0.1))
    arm(m, (1.36, 0.02, 3.22), (1.74, 0.10, 2.40), (1.62, -0.72, 2.12), (1, 0, 0.1))
    head(m)
    ring(m)
    cannon(m)
    return m


def scene():
    """An empty file that holds only Meridian, in a collection named like its slot."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name, (color, rough, metal, glow) in MATERIALS.items():
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        b = mat.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = linear(color)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        if glow:
            b.inputs["Emission Color"].default_value = linear(color)
            b.inputs["Emission Strength"].default_value = glow
    ob = meridian().build(SLOT)
    me = ob.data
    low, top = min(v.co.z for v in me.vertices), max(v.co.z for v in me.vertices)
    k = HEIGHT / (top - low)
    me.transform(Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -low)))
    col = bpy.data.collections.new(SLOT)
    bpy.context.scene.collection.children.link(col)
    col.objects.link(ob)
    print("Meridian: scaled by %.3f, %d triangles" % (k, sum(len(p.vertices) - 2 for p in me.polygons)))
    return col


if __name__ == "__main__":
    args = sys.argv[1:]
    scene()
    if "--blend" in args:
        i = args.index("--blend")
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[i + 1]), compress=True)
        del args[i : i + 2]
    if args:
        from export_glb import export

        export(args[0])
