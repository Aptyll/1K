"""The pieces of the nature side: curled trees, rocks, root curb, the grown road, moss yard, small plants and the root border."""
from sculpt import *
from geo import ball

PU = np.array([-1, -.55, 0, .55, 1.])
def plate(M, base, d, up, L, W, arc=1.1, curl=1.5, cup=.34, nl=11, warm=1.0, thick=.07, peak=.55):
    """One big sculpted leaf: a single strong curve, a crisp spine, a rolled tip.
    Light, middle and dark are painted on as clear steps: cool and dark at the root, warm at the tip, cool below."""
    d = unit(d); up = unit(np.asarray(up, float) - np.dot(up, d) * d); s = np.cross(d, up); t = np.linspace(0, 1, nl) ** .92; dt = np.diff(t)
    th = -.35 * arc * np.sin(np.pi * t) + arc * t ** 1.5 + curl * smooth(.68, 1.05, t) ** 1.5; X = np.r_[0, np.cumsum(np.cos(th[1:]) * dt)]; Z = -np.r_[0, np.cumsum(np.sin(th[1:]) * dt)]
    w = np.where(t < peak, .20 + .80 * np.sin(np.pi / 2 * t / peak) ** 1.3, np.cos(np.pi / 2 * np.clip((t - peak) / (1 - peak), 0, 1)) ** .7); w = np.maximum(w, .03) * W / 2; k = len(PU); top, bot, ct, cb = [], [], [], []
    for i in range(nl):
        nn = np.cos(th[i]) * up + np.sin(th[i]) * d; c = np.asarray(base) + L * (X[i] * d + Z[i] * up); lift = cup * w[i] * np.abs(PU) ** 1.3 * (1 - .5 * t[i]) + np.array([0, .03, -.05, .03, 0]) * W
        q = c + np.outer(w[i] * PU, s) + np.outer(lift, nn); top.append(q); bot.append(q - np.outer(thick * W * (1 - .75 * np.abs(PU)) + .01 * W, nn))
        g = lerp(col("leaf_cool"), col("leaf_mid"), smooth(.16, .34, t[i]) * (.35 + .65 * warm)); g = lerp(g, col("leaf_warm"), .55 * smooth(.50, .66, t[i]) * warm); g = lerp(g, col("leaf_tip"), smooth(.78, .92, t[i]) * warm)
        cc = np.tile(g, (k, 1)); cc[2] = g * .62; cc[[1, 3]] = g * [[1.0], [.86]]; cc[[0, 4]] = lerp(g, col("leaf_tip"), .22 * warm); ct.append(cc); cb.append(np.tile(lerp(col("leaf_under"), g, .15), (k, 1)))
    n = nl * k; f = []
    for i in range(nl - 1):
        for a_ in range(k - 1): a, b, c, e = i * k + a_, i * k + a_ + 1, (i + 1) * k + a_ + 1, (i + 1) * k + a_; f += [(a, b, c, e), (n + e, n + c, n + b, n + a)]
        for a_ in (0, k - 1): a, e = i * k + a_, (i + 1) * k + a_; f.append((a, e, n + e, n + a))
    M.add(np.concatenate(top + bot), f, np.concatenate(ct + cb), "foliage")

def swirl(M, size, n=9, at=(0, 0, 0), turn=0., hand=1, seed=0):
    """The curled tree's idea lying on the ground: leaves laid along one spiral, each over the last, from a long dark sweep outside to a small bright curl in the middle."""
    r = np.random.default_rng(seed); at = np.asarray(at, float)
    for j in range(n):
        q = j / (n - 1); a = turn + hand * (.2 + 5.6 * q ** .9); L = size * (1.55 - .95 * q); o = np.array([math.cos(a), math.sin(a), 0]); side = np.array([-o[1], o[0], 0]) * hand; e = .30 + .95 * q ** 1.2
        d = (o * .80 - side * .60) * math.cos(e) + np.array([0, 0, math.sin(e)]); lift = np.array([0, 0, .04 + .34 * q * size])
        plate(M, at + o * (.10 + .16 * (1 - q)) * size + lift, d, np.array([0, 0, 1.]) - o * .25, L, L * (.62 + .06 * q), arc=.75 + .35 * q, curl=1.5, warm=.10 + .90 * q ** .8)

def bush(size=1.0, seed=0):
    M = Mesh(); swirl(M, size, 9, seed=seed, turn=2.6); return M

def cluster(seed=0):
    """A mass with one outline: a tall swirl, and two smaller ones turning the other way against it."""
    M = Mesh(); swirl(M, 1.25, 10, (0, .25, .1), 2.4, 1, seed); swirl(M, .78, 7, (1.45, -.55, 0), .9, -1, seed); swirl(M, .58, 6, (-1.05, -.95, 0), 3.4, -1, seed); return M

def crook(H=6.4, R=1.55, r0=.42, lean=.7, turns=1.5, fronds=9, tilt=.22, seed=1, roots=6, step=None, fl=1.):
    rng = np.random.default_rng(seed); M = Mesh(); P, c = crook_path(H, R, lean, turns, tilt); s = np.linspace(0, 1, len(P))
    rad = r0 * (1 - .72 * s ** .85) + r0 * .55 * np.exp(-s * 15); step = step or r0 * .062
    belly = lambda u: smooth(.30, .46, u)
    def dress(u, a, r):
        fl_ = np.abs(np.cos(.5 * (8 * a + 16 * u))) ** .5 - .7
        # inside of the curl: a smooth, segmented channel with raised lips
        b = np.exp(-(np.angle(np.exp(1j * (a - ain))) / .62) ** 4) * belly(u); seg = np.abs(np.sin(np.pi * u * 34)) ** .35
        return r * ((.34 * fl_ + .05 * np.sin(9 * a + 60 * u) * np.sin(3 * a - 31 * u)) * (1 - .45 * u) * (1 - b) + b * (-.26 + .17 * seg))
    T, N, B = frames(P); C = np.array([c[0], 0, c[2]]); i = 160; ain = 0.0 if np.dot(N[i], C - P[i] * [1, 0, 1]) > 0 else np.pi
    trunk = Limb(P, rad, dress=dress); L = []
    for j in range(roots):
        a = 2 * np.pi * (j + rng.uniform(-.25, .25)) / roots + .3; ln = r0 * rng.uniform(3.4, 5.6); d = np.array([math.cos(a), math.sin(a), 0]); q = np.array([-d[1], d[0], 0]); t = np.linspace(0, 1, 40)[:, None]
        w = rng.choice([-1, 1]) * rng.uniform(.18, .34)
        Q = d * (r0 * .35 + ln * t) + q * w * ln * np.sin(t * 3.6) * t ** .6 + np.array([0, 0, 1]) * r0 * (2.1 * (1 - t) ** 2.6 + .10 - .42 * t ** 2.5 + .22 * np.sin(t * 7 + j) * t * (1 - t) * 2)
        L.append(Limb(Q, r0 * (.60 * (1 - t[:, 0]) ** 1.1 + .10), ref=(0, 0, 1), dress=flute(5, .28, 9)))
    def f(p):
        d = trunk(p)
        for l in L: d = smin(d, l(p), r0 * .42)
        return smax(d, -(p[:, 2] + .25 * r0), .02)
    def paint(p, n, edge, ao):
        _, i, u, a = trunk.where(p); u = np.clip(u, 0, 1); h = np.clip(p[:, 2] / H, 0, 1)
        g = lerp(col("bark_dark"), col("bark_light"), (.25 + .75 * smooth(.0, .8, u))[:, None]); 
        b = (np.exp(-(np.angle(np.exp(1j * (a - ain))) / .66) ** 4) * belly(u))[:, None]; g = lerp(g, lerp(col("bark_tip"), col("belly"), smooth(.4, .9, u)[:, None]), b * .9)
        m = smooth(.35, .75, n[:, 2] + .35 * noise(p / r0, 2.2, 3)) * smooth(3.4 * r0, .7 * r0, p[:, 2]); g = lerp(g, lerp(col("moss_dark"), col("moss_light"), np.clip(n[:, 2], 0, 1)[:, None]), m[:, None] * .9)
        
        return shade(g, edge, ao)
    end = P[-1]; cy = P[P[:, 2] > c[2]][:, 1].mean(); O = np.array([c[0] + .02 * R, -tilt * max(c[2] - .45 * H, 0), c[2] - .02 * R])
    lo = np.r_[P.min(0) - r0 * 1.5]; hi = P.max(0) + r0 * 1.4
    for l in L: lo = np.minimum(lo, (l.P - l.R[:, None] * 1.4).min(0)); hi = np.maximum(hi, (l.P + l.R[:, None] * 1.4).max(0))
    lo[2] = -.3 * r0; v, fa, co = sculpt(f, lo, hi, step, paint, ao=tuple(r0 * k for k in (.15, .4, .9, 1.8))); M.add(v, fa, co, "bark")
    # the captured light, held by the last curl and three thin tendrils
    n0 = len(M.v); ball(M, O, R * .17, col("frond_dark"), "foliage", 4); q = (M.v[-1] - O) / (R * .17); a_ = np.arctan2(q[:, 2], q[:, 0]) + 1.6 * q[:, 1]
    fold_ = np.abs(np.cos(2.5 * a_)) ** .6; M.v[-1] = O + q * (R * .17 * (.80 + .22 * fold_))[:, None] * [1, 1.15, 1]; M.c[-1] = lerp(col("frond_dark"), col("frond_light"), (.15 + .6 * fold_)[:, None])
    for y in (-1, 1):
        t = np.linspace(0, 1, 30); ang = 2.6 + 3.6 * t; rr = R * (.245 + .05 * (1 - t)); st = (1 - t)[:, None] ** 2
        Q = O + np.c_[rr * np.cos(ang) , y * R * .17 * np.sin(np.pi * np.clip(t * 1.1, 0, 1)), rr * np.sin(ang)]; Q = Q * (1 - st) + end * st
        from geo import tube; tube(M, Q, np.maximum(rad[-1] * .55 * (1 - t) ** .7, .012 * R), lambda u, a: np.tile(lerp(col("bark_tip"), col("belly"), u), (len(a), 1)), seg=9)
    # a mane of overlapping plates, long on the shoulder and tight at the curl: one big wave from far away
    for j, u in enumerate(np.linspace(.90, .30, fronds)):
        i = int(u * (len(P) - 1)); ce = np.array([c[0], P[i][1], c[2]]); out = unit(P[i] - ce) if u > .48 else unit(lerp([-1., 0, .25], unit(P[i] - ce), smooth(.30, .48, u)))
        size = fl * R * (1.45 * np.exp(-((u - .46) / .20) ** 2) + .34)
        for sg in (-1, 1): plate(M, P[i] + np.array([0, sg * rad[i] * .4, 0]), out * .62 + np.array([0, sg * .78, 0]) - T[i] * .55, unit(T[i] + out * .6), size * .92, size * .60, arc=1.0, curl=1.2)
        plate(M, P[i] + out * rad[i] * .6, out * .85 - T[i] * .75, unit(T[i] + out * .5), size * 1.08, size * .74, arc=.8, curl=1.6)
    return M

def boulder(size, seed, step=None, layers=3, moss=1.0, M=None, pos=(0, 0, 0)):
    """Boulder cut from big planes, split by tilted layers, with one deep crack and a draped moss blanket."""
    r = np.random.default_rng(seed); size = np.asarray(size, float); h = size / 2; m = size.min(); step = step or size.max() / 85
    az = 2 * np.pi * (np.arange(7) + r.uniform(-.28, .28, 7)) / 7; N = unit(np.c_[np.cos(az), np.sin(az), r.uniform(-.05, .38, 7)]); az = az[::2] + r.uniform(.2, .6, 4)
    N = np.r_[N, unit(np.c_[np.cos(az), np.sin(az), r.uniform(.7, 1.1, 4)]), unit([[r.uniform(-.18, .18), -.14, 1]])]; D = np.r_[r.uniform(.72, .92, 7), r.uniform(.80, .98, 4), .78]
    k = unit(np.array([r.uniform(-.25, .25), r.uniform(-.2, .2), 1])); cr = unit(np.array([1, r.uniform(-.5, .5), r.uniform(-.3, .3)])); co_ = r.uniform(-.15, .2)
    def base(p):
        q = p / h; d = np.full(len(p), -9.)
        for n, o in zip(N, D): d = smax(d, (q @ n - o) * m * .5, .035 * m)
        z = q @ k; j = np.floor((z + 1) * layers / 1.7); fr = (z + 1) * layers / 1.7 - j
        d = d + .026 * m * (np.exp(-(np.minimum(fr, 1 - fr) / .055) ** 2)) + .030 * m * (np.sin(j * 2.4 + seed) * (1 - smooth(.86, 1, fr)) + np.sin((j + 1) * 2.4 + seed) * smooth(.86, 1, fr))   # shelves
        return d
    def f(p):
        q = p / h; d = base(p); e = .02 * m; up = (base(p + [0, 0, e]) - d) / e
        k_ = moss * smooth(.62, .95, up + .3 * noise(q, 2.6, seed + 1) + .5 * (q[:, 2] - .45)); return smax(d - .05 * m * k_, -(p[:, 2] + .55 * h[2]), .02)
    def paint(p, n, edge, ao):
        q = p / h; g = lerp(col("stone_dark"), col("stone_light"), (.12 + .38 * smooth(-.15, .05, n[:, 2]) + .40 * smooth(.42, .58, n[:, 2] - .35 * n[:, 0]))[:, None]); z = q @ k; j = np.floor((z + 1) * layers / 1.7); g = g * (1 + .10 * np.sin(j * 2.4 + seed))[:, None]
        e = .02 * m; up = (base(p + [0, 0, e]) - base(p)) / e; k_ = moss * smooth(.68, .86, up + .3 * noise(q, 2.6, seed + 1) + .5 * (q[:, 2] - .45))
        ms = lerp(col("moss_dark"), col("moss_light"), (.35 + .6 * smooth(.80, .9, n[:, 2]))[:, None]); return shade(lerp(g, ms, k_[:, None]), edge, ao, .5, .6)
    M = M or Mesh(); v, fa, co = sculpt(f, -h * 1.35, h * 1.35, step, paint, ao=tuple(m * k for k in (.04, .1, .25, .5))); v[:, 2] += .5 * h[2]; M.add(v + np.asarray(pos), fa, co, "stone"); return M

def curb(step=.025):
    """4 m braided root border. Repeats end to end exactly."""
    w = np.pi / 2; x = np.linspace(-3, 3, 200)
    fl = lambda n, a_, tw: (lambda u, a, r: r * a_ * (np.abs(np.cos(.5 * (n * a + tw * 2 * np.pi * u * 6 / 4))) ** .55 - .7))
    A = Limb(np.c_[x, .15 * np.sin(w * x), .17 + .08 * np.cos(w * x)], .255 + .03 * np.cos(w * x), dress=fl(6, .17, 2)); B = Limb(np.c_[x, -.21 * np.sin(w * x + .5), .13 - .09 * np.cos(w * x + .3)], .19 - .025 * np.cos(w * x), dress=fl(5, .17, -2))
    C = [Limb(np.c_[x, y + .10 * np.sin(w * x * k + ph), .03 + .05 * np.sin(w * x * k + ph + 1)], .075 + 0 * x) for y, k, ph in ((-.36, 2, 0), (.37, 1, 2))]
    def f(p):
        d = smin(A(p), B(p), .06)
        for c in C: d = smin(d, c(p), .05)
        return smin(d, p[:, 2] - .015 * np.cos(w * p[:, 0] * 2) + .02, .10)
    def paint(p, n, edge, ao):
        a, b = A(p), B(p); g = lerp(col("bark_dark"), col("bark_light"), np.where(a < b, .72, .42)[:, None] * np.clip(.6 + 1.0 * p[:, 2], 0, 1)[:, None]); per = np.c_[np.cos(w * p[:, 0]), np.sin(w * p[:, 0]), p[:, 1] * 2.5, p[:, 2] * 2]
        gd = np.minimum(np.minimum(a, b), np.minimum(C[0](p), C[1](p))); m = np.maximum(smooth(.02, .06, gd), smooth(.72, .95, n[:, 2] + .4 * noise(per, 2.4, 2)) * .85); ms = lerp(col("moss_dark"), col("moss_light"), np.clip(.15 + 1.3 * p[:, 2], 0, 1)[:, None])
        return shade(lerp(g, ms, m[:, None]), edge, ao)
    v, fa, co = sculpt(f, (-2.2, -.5, -.12), (2.2, .5, .68), step, paint, ao=(.04, .1, .2, .4), crop=8); M = Mesh(); M.add(v, fa, co, "bark"); M.add([[-2, -.58, -.07], [2, -.58, -.07], [2, .58, -.07], [-2, .58, -.07]], [(3, 2, 1, 0)], col("ground") * .6, "ground-moss"); M.open = True; return M

# ---------------- ground as one continuous sheet, cut into tiles ----------------
def pnoise(X, Y, L, f, seed):
    r = np.random.default_rng(seed); o = 0
    for _ in range(9): a, b = r.integers(-f, f + 1, 2); o = o + np.sin(2 * np.pi * (a * X + b * Y) / L + r.uniform(0, 6.28))
    return o / 4
STRANDS = np.array([1.5, 1.95, 1.55, 2.05, 1.6, 1.85, 1.5]); STRANDS = STRANDS / STRANDS.sum() * 12
STRAND_MID = np.cumsum(STRANDS) - STRANDS / 2 - 6
def lane_sheet(L=12., n=360):
    """The road the forest grew: broad flat roots lying side by side along the marching direction, worn smooth and skinned with moss. Joints are soft dips, not lines."""
    g = np.arange(n) * L / n; X, Y = np.meshgrid(g, g); P = lambda f, s: pnoise(X, Y, L, f, s); ed = np.r_[0, np.cumsum(STRANDS)]; w = 2 * np.pi / L
    d = np.full(X.shape, 9.); sid = np.zeros(X.shape, int)
    for k, e in enumerate(ed): y = e + (.20 * np.sin(w * X + k * 1.9) + .09 * np.sin(2 * w * X + k * 2.7)) * (0 < k < len(ed) - 1); d = np.minimum(d, np.abs(Y - y)); sid += (Y > y)
    sid = np.clip(sid - 1, 0, len(STRANDS) - 1); tint = np.random.default_rng(5).uniform(-1, 1, len(STRANDS))[sid]; dip = np.exp(-(d / .24) ** 2); side = smooth(3.4, 6, np.abs(Y - 6))
    h = .016 * smooth(0, .8, d) - .026 * dip + .006 * P(3, 4); moss = np.clip(.15 + .75 * side + .55 * smooth(-.1, .7, P(4, 8) + .3 * P(9, 13)) + .30 * dip, 0, 1)
    fib = np.sin(2 * np.pi * (Y * 2.6 + .35 * np.sin(w * X + sid) + .2 * np.sin(2 * w * X)))  # faint grain that follows the roots
    base = lerp(col("flag_dark"), col("flag_light"), np.clip(.52 + .10 * tint + .035 * fib + .10 * P(3, 2), 0, 1)[..., None]); c = lerp(base, lerp(col("moss_dark"), col("moss_light"), .42), (.70 * moss)[..., None]) * (1 - .24 * dip)[..., None]
    return h, c, L, n

def yard_sheet(L=12., n=300, seed=5):
    """Moss in two flat tones: long sweeping shapes with one clear edge, a little higher where lighter."""
    g = np.arange(n) * L / n; X, Y = np.meshgrid(g, g); w = 2 * np.pi / L
    q = np.sin(w * (Y + 1.5 * np.sin(w * X + .6)) + 1.0) + .42 * np.sin(w * (2 * X - Y) + 2.2) + .22 * np.sin(w * (X + 3 * Y) + seed); k = smooth(.32, .56, q); m = smooth(-1.04, -.80, q)
    return .07 * smooth(.25, .85, q) - .03, lerp(lerp(col("ground_low"), col("ground"), m[..., None]), col("ground_hi"), k[..., None]), L, n

def cut(sheet, x0, y0, w, h, nx, ny, mat, skirt=.25):
    """Rectangle of a repeating sheet as a light mesh. x0, y0 are the lower corner on the sheet; the pivot is the middle."""
    H, C, L, n = sheet; gx, gy = np.linspace(0, w, nx + 1), np.linspace(0, h, ny + 1); X, Y = np.meshgrid(gx, gy); uv = np.array([(Y.ravel() + y0) / L * n, (X.ravel() + x0) / L * n])
    S = lambda A: map_coordinates(A, uv, order=1, mode="grid-wrap"); e = L / n; dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * e); dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * e)
    M = Mesh(); m = nx + 1; a = (np.arange(ny)[:, None] * m + np.arange(nx)).ravel(); V = np.c_[X.ravel() - w / 2, Y.ravel() - h / 2, S(H)]; c = np.c_[S(C[..., 0]), S(C[..., 1]), S(C[..., 2])]; M.add(V, np.c_[a, a + 1, a + m + 1, a + m], c, mat)
    M.normals = unit(np.c_[-S(dx), -S(dy), np.ones(len(V))]); return M

# ---------------- supporting plants and set pieces ----------------
from geo import tube
def barkc():
    def f(t, a): return np.tile(lerp(lerp(col("bark_dark"), col("bark_light"), smooth(0, .75, t)), col("bark_tip"), smooth(.8, 1, t) * .7), (len(a), 1)) * (1 + .16 * np.cos(5 * a))[:, None]
    return f
def sprouts(n=6, H=.9, seed=0):
    """Family of young crooks, no light yet. Small echo of the big plant."""
    r = np.random.default_rng(seed); M = Mesh()
    for j in range(n):
        h = H * (1 if j == 0 else r.uniform(.45, .85)); P, _ = crook_path(h, h * .23, h * .10, 1.35, .15); a = r.uniform(-.8, .8) + (np.pi if j % 2 else 0); P = resample(P, 64); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
        o = np.array([0, 0, -.03]) if j == 0 else np.array([math.cos(j * 2.4), math.sin(j * 2.4), 0]) * H * r.uniform(.25, .45); s = np.linspace(0, 1, 64)
        tube(M, P @ R.T + o, h * (.062 - .034 * s + .03 * np.exp(-s * 12)), lambda t, an: np.tile(lerp(col("frond_dark"), col("frond_light"), smooth(.1, .9, t)), (len(an), 1)) * (1 + .14 * np.cos(4 * an))[:, None], "foliage", seg=9, ref=R @ [0, 1, 0], ridge=.07, lobes=4)
        for g in (0, 2.2, 4.3): d = np.array([math.cos(g + j), math.sin(g + j), .8]); plate(M, o, d, (0, 0, 1), h * .42, h * .24, nl=6)
    return M

def _bark(limbs, k, lim, lo, hi, step, mossy=.55, cutz=-.2):
    def f(p):
        d = limbs[0](p)
        for l in limbs[1:]: d = smin(d, l(p), k)
        return smax(d, -(p[:, 2] - cutz), .02)
    def paint(p, n, edge, ao):
        g = lerp(col("bark_dark"), col("bark_light"), np.clip(.3 + p[:, 2] / lim * .6, 0, 1)[:, None]); m = smooth(mossy, mossy + .3, n[:, 2] + .35 * noise(p, 2.0, 3)); return shade(lerp(g, lerp(col("moss_dark"), col("moss_light"), np.clip(n[:, 2], 0, 1)[:, None]), m[:, None] * .92), edge, ao)
    return sculpt(f, lo, hi, step, paint, sm=.45)

def tuft(seed=0):
    """Five chunky blades that all bend one way, like hair in wind."""
    r = np.random.default_rng(seed); M = Mesh()
    for j in range(5):
        a = -.5 + .42 * j + r.uniform(-.1, .1); o = np.array([math.cos(a), math.sin(a), 0]); L = (.62, .85, 1., .8, .55)[j]
        plate(M, np.array([.10 * (j - 2), .06 * (j % 2), -.03]), o * .55 + np.array([0, 0, .85]), np.array([0, 0, 1]) - o * .4, L * .72, L * .24, arc=1.2, curl=.9, nl=7, warm=.6)
    return M

def seam(seed=0):
    """The growing border, 12 m wide. The road's own roots run on past x = 0, join into a few huge ones and grip the machine paving; moss only skins them."""
    r = np.random.default_rng(seed); L = []; K = []; WID = []; t = np.linspace(0, 1, 70)
    for i, (y0, wd) in enumerate(zip(STRAND_MID, STRANDS)):
        long, big = [(1.5, .26), (3.4, .60), (0, 0), (1.9, .32), (2.9, .72), (0, 0), (2.4, .46)][(i + 3 * seed) % 7]
        if not big: continue
        for j, off in enumerate((-.30, .02, .31)):
            if j != 1 and (big < .5 or j == 2 * (i % 2)): continue
            ln = long * (1 if j == 1 else r.uniform(.30, .80)); r0 = big if j == 1 else big * .45; sg = r.choice([-1, 1]); y1 = y0 + off * wd; curl = j == 1 and big > .4
            y = y1 + (off * 1.1 * t ** 1.6 + sg * .16 * np.sin(t * 5.5 + i) * t) * min(ln, 1.6); x = 1.5 - (ln + 1.5) * t; on = smooth(.0, .55, (1.5 - x) / 1.5 * .6)
            z = -r0 * 1.35 + r0 * 1.55 * on + .16 * r0 * np.sin(t * 9 + j) * on - r0 * .55 * t ** 3
            Q = np.c_[x, y, z]; rad = r0 * (1.12 - (.62 if curl else .92) * t ** 1.15)
            if curl:
                ph = np.linspace(0, 7.5, 50); R0 = r0 * 1.35; q = R0 * np.exp(-.17 * ph); T = unit((Q[-1] - Q[-5]) * [1, 1, 0]); S = np.array([-T[1], T[0], 0]) * sg
                E = Q[-1] + np.outer(q * np.sin(ph), T) + np.outer(R0 - q * np.cos(ph), S); Q = relax(np.r_[Q, E[1:]], 4); rad = np.r_[rad, rad[-1] * (1 - .6 * np.linspace(0, 1, 49))]
            L.append(Limb(Q, np.maximum(rad, .022), ref=(0, 0, 1), dress=flute(5, .30, 7)))
            m = Q[:70]; K.append(m[:, :2]); WID.append(.62 * wd * smooth(-1.1, 1.0, m[:, 0]) * (.5 if j != 1 else 1) + .10 * (1 - t))
            for k in (r.choice(np.arange(30, 56), 1) if j == 1 else ()):  # rootlets leave forwards, like fingers
                t2 = np.linspace(0, 1, 30); T2 = unit((Q[k + 2] - Q[k]) * [1, 1, 0]); S2 = np.array([-T2[1], T2[0], 0]) * r.choice([-1, 1]); l2 = big * 2.2
                L.append(Limb(Q[k] + np.outer(l2 * t2, T2) + np.outer(l2 * .55 * t2 ** 1.5, S2) + np.outer(-(Q[k][2] - .015) * t2 ** .8, [0, 0, 1]), np.maximum(rad[k] * (.55 - .45 * t2), .02), ref=(0, 0, 1)))
    tree = cKDTree(np.concatenate(K)); wv = np.concatenate(WID); nz = lambda p: noise(np.c_[p[:, :2], p[:, 0] * 0], 5, 3)
    def skin(p):
        d, i = tree.query(p[:, :2], k=8, workers=4); return (d - wv[i]).min(1) + .05 * nz(p)
    def f(p):
        d = np.full(len(p), 9.)
        for l in L:
            b0, b1 = l.P.min(0) - .5, l.P.max(0) + .5; m = ((p > b0) & (p < b1)).all(1)
            if m.any(): d[m] = smin(d[m], l(p[m]), .06)
        g = skin(p); top = .045 * np.sqrt(np.clip(-g / .25, 0, 1)) * smooth(.5, -.5, p[:, 0]) - .035 * smooth(-.02, .10, g) - .045 * smooth(.3, 1.4, p[:, 0] + .12 * nz(p)); return smin(d, p[:, 2] - top, .10)
    def paint(p, n, edge, ao):
        g = lerp(col("bark_dark"), col("bark_light"), (.15 + .30 * smooth(-.1, .2, n[:, 2]) + .45 * smooth(.55, .75, n[:, 2]))[:, None]); near = smooth(-.10, .02, -skin(p)) * smooth(.16, .05, p[:, 2]); m = np.maximum(near, smooth(.62, .74, n[:, 2] + .20 * noise(p, 1.2, 6)) * smooth(-.9, -.2, p[:, 0]))
        ms = lerp(lerp(col("moss_dark"), col("moss_light"), .55), lerp(col("flag_dark"), col("flag_light"), .55), smooth(.0, .8, p[:, 0])[:, None]); m = np.maximum(m, smooth(.45, 1.0, p[:, 0])); q = smooth(1.1, .5, p[:, 0]); return shade(lerp(g, ms, m[:, None]), edge * q, 1 - (1 - ao) * q, .3, .5, .5)
    lo = np.min([l.P.min(0) for l in L], 0) - .3; hi = np.array([1.45, 6., 1.5]); lo[1] = -6.; lo[2] = -.055
    v, fa, c = sculpt(f, lo, hi, .042, paint, ao=(.04, .1, .2, .35)); keep = ~((v[fa][:, :, 2] < -.034).all(1)); M = Mesh(); M.add(v, fa[keep], c, "ground-moss"); M.open = True; return M

def outcrop(seed=31):
    M = boulder((1.7, 1.4, 4.4), seed, layers=6); boulder((1.4, 1.2, 2.3), seed + 3, layers=4, M=M, pos=(1.05, -.25, 0)); boulder((1.1, 1.0, 1.0), seed + 5, layers=2, M=M, pos=(-.95, -.55, 0)); return M

def bank():
    """Where the valley floor ends at the gorge: three great buttresses, tied together by two roots that go over the edge. The top meets the yard at x = 0 of the piece; it is 12 m wide and drops 12 m."""
    B = [((1.6, -3.9, -6.2), (2.9, 2.7, 6.2)), ((1.1, .6, -6.6), (2.6, 2.6, 6.6)), ((1.9, 4.3, -6.1), (3.0, 2.4, 6.1))]; r = np.random.default_rng(3); N = []
    for _ in B: a = np.linspace(0, 2 * np.pi, 6, endpoint=False) + r.uniform(-.25, .25, 6); N.append(np.r_[unit(np.c_[np.cos(a), np.sin(a), r.uniform(.02, .16, 6)]), [[0, 0, 1.]]])
    t = np.linspace(0, 1, 90); L = []
    for y0, y1, r0, w in ((2.7, .2, .62, .9), (-1.7, -3.6, .44, -.7)):
        x = 3.0 - 4.9 * smooth(0, .45, t) + .5 * smooth(.5, 1, t); z = .25 - 10.5 * np.clip((t - .30) / .70, 0, 1) ** 1.25 - 1.2 * smooth(.20, 0, t); L.append(Limb(relax(np.c_[x, y0 + (y1 - y0) * t + w * np.sin(t * 6), z], 6), r0 * (1.15 - .85 * t) * (.35 + .65 * smooth(0, .25, t)), ref=(0, 1, 0), dress=flute(5, .30, 9)))
    def rock(p):
        d = np.full(len(p), 99.)
        for (c, h), nn in zip(B, N):
            q = (p - c) + [0, 0, .16]; e = np.full(len(p), -99.)
            for v in nn: e = smax(e, q @ v - np.abs(v * h).sum() * (1 if v[2] > .9 else .78), .22)
            d = smin(d, e, .12)
        return smin(d, np.maximum(np.maximum(p[:, 2] + .22, 1.3 - p[:, 0]), np.abs(p[:, 1]) - 6), .2)
    def f(p):
        d = rock(p)
        for l in L: d = smin(d, l(p), .10)
        return d
    def paint(p, n, edge, ao):
        deep = smooth(-1.5, -10, p[:, 2])[:, None]; g = lerp(col("stone_dark"), col("stone_light"), (.10 + .42 * smooth(.0, .22, -n[:, 1] - .35 * n[:, 0]) + .30 * smooth(.35, .5, n[:, 2]))[:, None])
        cap = smooth(.62, .72, n[:, 2]) * smooth(-1.1, -.8, p[:, 2]); g = lerp(g, lerp(col("ground"), col("ground_hi"), .35), cap[:, None]); b = np.min([l(p) for l in L], 0); w = smooth(.10, .03, b)[:, None]
        g = lerp(g, lerp(col("bark_dark"), col("bark_light"), (.12 + .58 * smooth(.05, .45, n[:, 2] - n[:, 1] * .5))[:, None]), w); return lerp(shade(g, edge, ao, .25, .35, .5), col("deep"), deep * .85)
    v, fa, c = sculpt(f, (-3.2, -6.0, -12.0), (4.0, 6.0, 1.1), .1, paint, ao=(.12, .35, .8, 1.6)); M = Mesh(); M.add(v, fa, c, "stone"); M.open = True; return M
