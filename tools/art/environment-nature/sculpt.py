"""Sculpting with distance fields: forms blend into each other like clay, then get painted by height, crevice and edge."""
import numpy as np, bpy, math
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from skimage.measure import marching_cubes
from geo import lerp, smooth, unit, col, resample, relax, frames, Mesh

def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

class Limb:
    """Tapered limb along a path. dress(s, ang, r) returns the surface offset, so bark can be carved in its own space."""
    def __init__(s, P, R, ref=(0, 1, 0), dress=None):
        n = max(60, int(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() / (np.min(R) * .35)))
        n = min(n, 1600); t0 = np.linspace(0, 1, len(P)); s.P = resample(P, n); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        s.R = np.interp(np.linspace(0, d[-1], n), d, np.broadcast_to(R, (len(P),))); s.len = d[-1]
        s.T, s.N, s.B = frames(s.P, ref); s.tree = cKDTree(s.P); s.dress = dress
    def where(s, p):
        d, i = s.tree.query(p, workers=4); v = p - s.P[i]; ax = (v * s.T[i]).sum(1)
        return d, i, i / (len(s.P) - 1) + ax / s.len, np.arctan2((v * s.B[i]).sum(1), (v * s.N[i]).sum(1))
    def __call__(s, p):
        d, i, u, a = s.where(p); r = s.R[i]; h = s.len / (len(s.P) - 1) * .55; ax = np.clip(((p - s.P[i]) * s.T[i]).sum(1), -h, h); d = np.sqrt(np.maximum(d * d - ax * ax, 0))
        return d - r - (s.dress(np.clip(u, 0, 1), a, r) if s.dress else 0)

def flute(n, amp, twist, fade=lambda u: 1.0, sharp=.55):
    """Rounded ridges with tight creases, winding around the limb."""
    return lambda u, a, r: r * amp * fade(u) * (np.abs(np.cos(.5 * (n * a + twist * u))) ** sharp - .7)

def field(f, lo, hi, step):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / step / 4).astype(int) * 4 + 1
    ax = [lo[k] + np.arange(n[k]) * step for k in range(3)]
    ca = [a[::4] for a in ax]; G = np.stack(np.meshgrid(*ca, indexing="ij"), -1).reshape(-1, 3)
    D = f(G).reshape([len(a) for a in ca]).astype(np.float32)
    F = D
    for k in range(3):  # linear upsample
        i = np.arange(n[k]) / 4; j = np.minimum(i.astype(int), F.shape[k] - 2); w = (i - j).astype(np.float32).reshape([-1 if q == k else 1 for q in range(3)])
        F = np.take(F, j, k) * (1 - w) + np.take(F, j + 1, k) * w
    m = np.abs(F) < step * 9; I = np.argwhere(m); p = lo + I * step
    F[m] = np.concatenate([f(q) for q in np.array_split(p, max(1, len(p) // 800000))]).astype(np.float32)
    return F, lo

def sculpt(f, lo, hi, step, paint, ao=(.06, .15, .35, .7), sm=.6, crop=0):
    """Returns verts, faces, colours. paint(p, n, edge, ao) -> rgb, edge > 0 on ridges and < 0 in creases."""
    F, lo = field(f, lo, hi, step)
    if sm: F = gaussian_filter(F, sm)
    if crop: F = F[crop:-crop]; lo = lo + [crop * step, 0, 0]
    v, fa, _, _ = marching_cubes(F, 0, spacing=(step,) * 3); g = v / step
    S = lambda A, q: map_coordinates(A, q.T, order=1, mode="nearest")
    n = unit(np.c_[[S(np.gradient(F, axis=k), g) for k in range(3)]].T)
    w = gaussian_filter(F, 2.6); edge = np.clip(S(w, g) / step * 1.5, -1, 1)
    occ = np.zeros(len(v))
    for h, k in zip(ao, (.2, .25, .3, .3)): occ += k * np.clip(1 - S(F, g + n * h / step) / h, 0, 1)
    p = v + lo; return p, fa[:, ::-1], np.clip(paint(p, n, edge, np.clip(1 - occ, 0, 1)), 0, 1)

def noise(p, f, seed=0):
    """Cheap smooth noise, -1..1."""
    r = np.random.default_rng(seed); o = 0
    for _ in range(5): k = unit(r.normal(size=p.shape[1])) * f * r.uniform(.7, 1.4); o = o + np.sin(p @ k + r.uniform(0, 6.28) + 1.1 * np.sin(p @ k[::-1] * .7 + r.uniform(0, 6)))
    return o / 3.2

def shade(base, edge, ao, hi=.35, lo=.55, a=.6):
    """Painted look: lift ridges, sink creases, deepen contact areas (towards violet, never to black)."""
    e = edge[:, None]; c = base * (1 + hi * np.clip(e, 0, 1)) + .03 * np.clip(e, 0, 1); c = c * (1 - lo * np.clip(-e, 0, 1))
    k = (1 - ao)[:, None] * a; return c * (1 - k) + c * np.array([.40, .34, .42]) * k

# ---------------- signature plant ----------------
def crook_path(H, R, lean, turns, tilt):
    ph = np.linspace(0, turns * 2 * np.pi, 160); k = .165 / (turns / 1.55); r = R * np.exp(-k * ph)
    top = np.array([-lean, 0, H - R]); c = top + [R, 0, 0]; sp = np.c_[c[0] - r * np.cos(ph), 0 * ph, c[2] + r * np.sin(ph)]
    t = np.linspace(0, 1, 60)[:, None]; p1 = np.array([lean * .9, 0, H * .28]); p2 = top + [-.05 * R, 0, -.35 * H]
    P = np.r_[3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * top, sp[1:]]; P = relax(resample(P, 240), 40)
    P[:, 1] -= tilt * np.maximum(P[:, 2] - .45 * H, 0); return P, c
