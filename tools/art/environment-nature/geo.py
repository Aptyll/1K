"""Geometry helpers for the nature-side kit. Every shape is generated here, colours come from palette.py."""
import bpy, bmesh, math
import numpy as np
from palette import PAL, MATS

def lerp(a, b, t): return np.asarray(a) * (1 - t) + np.asarray(b) * t
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v):
    v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def col(name): return np.array(PAL[name], float)

class Mesh:
    def __init__(s): s.v = []; s.f = []; s.c = []; s.m = []; s.n = 0
    def add(s, v, f, c, mat):
        v = np.asarray(v, float); c = np.asarray(c, float)
        if c.ndim == 1: c = np.tile(c, (len(v), 1))
        s.v.append(v); s.c.append(c)
        s.f += [tuple(int(i) + s.n for i in q) for q in f]; s.m += [mat] * len(f); s.n += len(v)
    def build(s, name, sharp=38):
        me = bpy.data.meshes.new(name)
        V = np.concatenate(s.v); C = np.concatenate(s.c)
        me.from_pydata(V.tolist(), [], s.f)
        used = sorted(set(s.m), key=list(MATS).index)
        for u in used: me.materials.append(bpy.data.materials[u])
        me.polygons.foreach_set("material_index", [used.index(m) for m in s.m])
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        if getattr(s, 'normals', None) is None and not getattr(s, 'open', False):  # Blender would guess wrong for shells with a hole
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        if getattr(s, 'open', False): me.flip_normals()  # the sculptor writes faces inside out
        me.set_sharp_from_angle(angle=math.radians(sharp)); me.update()
        if getattr(s, 'normals', None) is not None: me.normals_split_custom_set_from_vertices(s.normals.tolist())
        return bpy.data.objects.new(name, me)

def resample(P, n):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, d[-1], n); return np.c_[[np.interp(t, d, P[:, k]) for k in range(3)]].T
def relax(P, it=6):
    P = P.copy()
    for _ in range(it): P[1:-1] = .25 * P[:-2] + .5 * P[1:-1] + .25 * P[2:]
    return P
def frames(P, ref=(0, 1, 0)):
    T = unit(np.gradient(P, axis=0)); B = np.tile(np.asarray(ref, float), (len(P), 1))
    B = unit(B - (B * T).sum(1, keepdims=True) * T); return T, unit(np.cross(B, T)), B

def tube(M, P, R, colf, mat="bark", seg=12, ref=(0, 1, 0), squash=1.0, ridge=0.0, lobes=5, twist=0.0):
    """colf(t along 0..1, angle array) -> colours. ridge gives a sculpted, fluted section."""
    P = np.asarray(P, float); n = len(P); R = np.broadcast_to(R, (n,)); T, N, B = frames(P, ref)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); V = []; C = []
    for i in range(n):
        t = i / (n - 1); r = R[i] * (1 + ridge * np.cos(lobes * a + twist * t))
        V.append(P[i] + np.outer(r * np.cos(a), N[i]) + np.outer(r * np.sin(a) * squash, B[i])); C.append(colf(t, a))
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    F += [tuple(range(seg))[::-1], tuple((n - 1) * seg + j for j in range(seg))]
    M.add(np.concatenate(V), F, np.concatenate(C), mat); return T, N, B

U = np.array([-1, -.62, -.13, 0, .13, .62, 1.])
def leaf(M, base, d, up, L, W, droop=.3, fold=.25, dark="leaf_dark", lite="leaf_light", rib="leaf_rib", nl=9, peak=.42, curl=0., mat="leaf"):
    """Thick, folded blade. d = growth direction, up = face normal, droop bends it down, curl rolls the tip in."""
    d = unit(d); up = unit(np.asarray(up, float) - np.dot(up, d) * d); s = np.cross(d, up)
    t = np.linspace(0, 1, nl); th = np.cumsum(np.r_[0, np.diff(t)] * (droop * 2.2 + curl * 6 * t ** 3))
    dx = np.r_[0, np.cumsum(np.cos(th[1:]) * np.diff(t))]; dz = -np.r_[0, np.cumsum(np.sin(th[1:]) * np.diff(t))]
    w = np.where(t < peak, np.sin(np.pi / 2 * np.clip(t / peak, 0, 1)) ** .7, np.cos(np.pi / 2 * (t - peak) / (1 - peak)) ** .85)
    w = np.maximum(w * W / 2, .012 * W); w[0] = .13 * W
    k = len(U); top = []; bot = []; ct = []; cb = []
    for i in range(nl):
        c = np.asarray(base) + L * (dx[i] * d + dz[i] * up); nn = np.cos(th[i]) * up + np.sin(th[i]) * d
        lift = fold * np.abs(U) * w[i] * 1.4 - .05 * W * np.exp(-(U / .16) ** 2) * (1 - t[i])
        top.append(c + np.outer(U * w[i], s) + np.outer(lift, nn))
        bot.append(top[-1] - np.outer(.07 * W * (1 - U ** 2) * (1 - .6 * t[i]) + 1e-4, nn))
        g = lerp(col(dark), col(lite), smooth(.05, 1, t[i])); cc = np.tile(g, (k, 1))
        cc[2:5] = lerp(g, col(rib), .55 * (1 - .6 * t[i])); cc[[0, -1]] = lerp(g, col(lite), .45)
        ct.append(cc); cb.append(cc * .6)
    n = nl * k; f = []
    for i in range(nl - 1):
        for j in range(k - 1):
            a, b, c, e = i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j
            f += [(a, b, c, e), (n + e, n + c, n + b, n + a)]
        for j in (0, k - 1):
            a, e = i * k + j, (i + 1) * k + j; f.append((a, e, n + e, n + a) if j == 0 else (n + a, n + e, e, a))
    M.add(np.concatenate(top + bot), f, np.concatenate(ct + cb), mat)

def ball(M, c, r, color, mat, sub=3, scale=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    v = np.array([q.co for q in bm.verts]); f = [[q.index for q in p.verts] for p in bm.faces]; bm.free()
    M.add(v * r * np.asarray(scale) + np.asarray(c), f, color, mat)
