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
    """7 m braided root border. Repeats end to end exactly."""
    w = 4 * np.pi / STRIP; x = np.linspace(-5, 5, 330)
    fl = lambda n, a_, tw: (lambda u, a, r: r * a_ * (np.abs(np.cos(.5 * (n * a + tw * 2 * np.pi * u * 20 / STRIP))) ** .55 - .7))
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
    v, fa, co = sculpt(f, (-3.7, -.5, -.12), (3.7, .5, .68), step, paint, ao=(.04, .1, .2, .4), crop=8); M = Mesh(); M.add(v, fa, co, "bark"); M.add([[-3.5, -.58, -.07], [3.5, -.58, -.07], [3.5, .58, -.07], [-3.5, .58, -.07]], [(3, 2, 1, 0)], col("ground") * .6, "ground-moss"); M.open = True; return M

# ---------------- ground: drawn shapes with real edges, so they stay crisp at any distance ----------------
STRANDS = np.array([2.3, 3.6, 2.5, 3.6]); STRANDS = STRANDS / STRANDS.sum() * 12
STRAND_EDGE = np.r_[0, np.cumsum(STRANDS)] - 6
STRAND_MID = STRAND_EDGE[:-1] + STRANDS / 2
STRIP = 7.0
def bands(M, normals, x, lines, tones):
    """Flat bands between neighbouring lines (y, z along x). Each band has its own vertices, so its colours end in a hard edge."""
    m = len(x); a = np.arange(m - 1)
    for (y0, z0), (y1, z1), (c0, c1) in zip(lines[:-1], lines[1:], tones):
        M.add(np.r_[np.c_[x, y0, z0], np.c_[x, y1, z1]], np.c_[a, a + 1, a + m + 1, a + m], np.r_[np.tile(c0, (m, 1)), np.tile(c1, (m, 1))], "ground-moss")
        slope = (z1 - z0) / np.maximum(np.abs(y1 - y0), 1e-3); n = unit(np.c_[0 * x, -np.clip(slope, -.5, .5), 0 * x + 1]); normals += [n, n]

def road(variant=0, nx=28):
    """The road the forest grew: flat roots lying side by side, each lapping over the next, with one lit edge. Both variants join each other."""
    x = np.linspace(-STRIP / 2, STRIP / 2, nx + 1); w = 2 * np.pi / STRIP; win = np.cos(np.pi * x / STRIP) ** 2; r = np.random.default_rng(20 + variant); share = np.random.default_rng(4); E = []
    for k, e in enumerate(STRAND_EDGE):
        inner = 0 < k < len(STRANDS); E.append(e + inner * (.09 * np.sin(w * x + share.uniform(0, 6.28)) + win * ((-1) ** (k + variant) * r.uniform(.3, .62) + .14 * np.sin(w * x + r.uniform(0, 6.28)))))
    M = Mesh(); N = []; tint = np.array([-.4, .5, -.1, .6])
    for k in range(len(STRANDS)):
        lo, hi = E[k], E[k + 1]; W = hi - lo; body = lerp(col("flag_dark"), col("flag_light"), .5 + .3 * tint[k]); z = lambda v: np.full(len(x), v)
        lip = .075 + .025 * np.sin(w * x + k * 2)
        lines = [(lo, z(-.03)), (lo + .10, z(-.005)), (lo + .38 * W, z(.02)), (hi - lip, z(.035)), (hi, z(.028))]
        bands(M, N, x, lines, [(col("flag_gap"), col("flag_gap")), (body * .86, body), (body, body * 1.05), (col("flag_edge"), col("flag_edge"))])
    # A root that splits off at one joint, crosses its neighbour and dives under at the next, so the road reads as grown and not as planks.
    for a, b, x0, x1, W in ((1, 2, -3.3, 3.2, 1.25),) if variant == 0 else ((3, 2, -3.2, 3.3, 1.35),):
        u = np.linspace(0, 1, nx + 1); xs = lerp(x0, x1, u); at = lambda k: np.interp(xs, x, E[k]); mid = lerp(at(a), at(b), smooth(.12, .88, u)); half = W / 2 * np.sin(np.pi * u) ** .6; lip = np.minimum(.08, half * .4); z = lambda v: np.full(nx + 1, v); body = lerp(col("flag_dark"), col("flag_light"), .75)
        bands(M, N, xs, [(mid - half, z(.03)), (mid - half + lip, z(.045)), (mid + half - lip, z(.06)), (mid + half, z(.05))], [(col("flag_gap"), col("flag_gap")), (body * .9, body * 1.05), (col("flag_edge"), col("flag_edge"))])
    M.normals = np.concatenate(N); return M

def yard(y=13., d=12.):
    """The floor of the valley: one calm tone. The moss shapes on it are pieces of their own."""
    x = np.linspace(-STRIP / 2, STRIP / 2, 3); M = Mesh(); N = []; bands(M, N, x, [(0 * x + y - d / 2, 0 * x - .03), (0 * x + y + d / 2, 0 * x - .03)], [(col("ground"), col("ground"))]); M.normals = np.concatenate(N); return M

def moss(L=10.5, W=4.6, bend=1.7, tail=.5, n=56):
    """One broad sweep of moss: a fat round head that thins along a curve, with a drawn edge. Same gesture as the leaves."""
    t = np.linspace(0, 1, n); P = np.c_[(t - .5) * L, bend * (np.sin(np.pi * t) - .6) + .5 * bend * t ** 2, 0 * t]; T = unit(np.gradient(P, axis=0)); S = np.c_[-T[:, 1], T[:, 0], 0 * t]
    half = W / 2 * np.sqrt(np.clip(1 - (1 - np.clip(t / .3, 0, 1)) ** 2, 0, 1)) * (1 - (1 - tail) * smooth(.3, 1, t)) * np.sqrt(np.clip(1 - (1 - np.clip((1 - t) / .16, 0, 1)) ** 2, 0, 1)); wob = 1 + .07 * np.sin(9 * t + 1)
    up = P + S * (half * wob)[:, None]; dn = P - S * (half * (2 - wob))[:, None]; mid = lambda k, z: np.c_[lerp(dn, up, k)[:, :2], np.full(n, z)]
    rim = np.minimum(.13 / np.maximum(2 * half, .3), .4)[:, None]; M = Mesh(); N = []; a = np.arange(n - 1)
    rows = [(mid(0, -.035), mid(rim * .8, .035), "ground_low", .8, -.5), (mid(rim * .8, .035), mid(1 - rim, .05), "ground_hi", 1., 0), (mid(1 - rim, .05), mid(1, .04), "ground_edge", 1., .2), (mid(1, .04), mid(1, -.035), "ground_low", .8, .5)]
    for p, q, c, k, lean in rows: M.add(np.r_[p, q], np.c_[a, a + 1, a + n + 1, a + n], col(c) * k, "ground-moss"); v = unit(S * lean + [0, 0, 1]); N += [v, v]
    M.normals = np.concatenate(N); return M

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

def outcrop(seed=31):
    M = boulder((1.7, 1.4, 4.4), seed, layers=6); boulder((1.4, 1.2, 2.3), seed + 3, layers=4, M=M, pos=(1.05, -.25, 0)); boulder((1.1, 1.0, 1.0), seed + 5, layers=2, M=M, pos=(-.95, -.55, 0)); return M

def bank():
    """Where the valley floor ends at the gorge: three great buttresses, tied together by two roots that go over the edge. The top meets the yard at x = 0 of the piece; it is 12 m wide and drops 12 m."""
    B = [((1.6, -3.9, -6.2), (2.9, 2.7, 6.2)), ((1.1, .6, -6.6), (2.6, 2.6, 6.6)), ((1.9, 4.3, -6.1), (3.0, 2.4, 6.1))]; r = np.random.default_rng(3); N = []
    for _ in B: a = np.linspace(0, 2 * np.pi, 6, endpoint=False) + r.uniform(-.25, .25, 6); N.append(np.r_[unit(np.c_[np.cos(a), np.sin(a), r.uniform(.02, .16, 6)]), [[0, 0, 1.]]])
    t = np.linspace(0, 1, 90); L = []
    for y0, y1, r0, w in ((2.7, .2, .62, .9), (-1.7, -3.6, .44, -.7)):
        x = .7 - 2.6 * smooth(0, .45, t) + .5 * smooth(.5, 1, t); z = .25 - 10.5 * np.clip((t - .30) / .70, 0, 1) ** 1.25 - 1.2 * smooth(.20, 0, t); L.append(Limb(relax(np.c_[x, y0 + (y1 - y0) * t + w * np.sin(t * 6), z], 6), r0 * (1.15 - .85 * t) * (.35 + .65 * smooth(0, .25, t)), ref=(0, 1, 0), dress=flute(5, .30, 9)))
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

# ---------------- plants of the shared world: a few thick cushions of leaves, each with one scalloped outline ----------------
def cushion(c, R, H, tilt=(0, 0), n=7, turn=0., cut=.30):
    """A thick pad of leaves: domed on top, flat below, with n broad scallops round the rim that fade towards the middle."""
    c = np.asarray(c, float); up = unit([tilt[0], tilt[1], 1.]); e = unit(np.cross([0, 1., 0], up)); g = np.cross(up, e)
    def local(p): q = p - c; x, y, z = q @ e, q @ g, q @ up; return np.hypot(x, y) / R, np.arctan2(y, x) + turn, z / H
    def d(p):
        r, a, z = local(p); a = a + .30 * np.sin(2 * a + turn) + .16 * np.sin(3 * a + 2 * turn); q = .5 * n * a; lobe = np.abs(np.cos(q)) ** .6 - .62 + .75 * (1 - np.abs(np.sin(q))) ** 1.6; s = (1 + .24 * lobe * smooth(.30, 1., r)) * (1 + .10 * np.sin(a + turn))
        z = z + .34 * r ** 2.2 + .10 * (1 - np.abs(np.cos(q)) ** .5) * smooth(.3, .9, r)
        return smax((np.sqrt((r / s) ** 2 + z ** 2 + 1e-6) - 1) * min(R, H) * .8, (-z - cut) * H, .10 * R)
    d.local = local; d.n = n; return d

def crown(M, pads, tones, step, extra=None, budget_mat="foliage"):
    lo = np.min([p[0] - p[1] * 1.3 for p in pads], 0); hi = np.max([p[0] + p[1] * 1.3 for p in pads], 0); D = [p[2] for p in pads]
    def f(p):
        d = D[0](p)
        for q in D[1:]: d = smin(d, q(p), .03)
        return d
    dark, mid, light, tip = [col(t) for t in tones]
    def paint(p, n, edge, ao):
        A = np.array([q(p) for q in D]); w = A.argmin(0); r = np.zeros(len(p)); z = r.copy()
        for i, q in enumerate(D): a = q.local(p); r = np.where(w == i, a[0], r); z = np.where(w == i, a[2], z)
        lit = n[:, 2] * .85 - n[:, 0] * .18 + n[:, 1] * .22; g = lerp(dark, mid, smooth(-.25, .35, lit)[:, None]); g = lerp(g, light, smooth(.35, .75, lit)[:, None]); g = lerp(g, tip, (.75 * smooth(.72, .95, lit) * smooth(.75, .35, r))[:, None])
        return shade(g, edge, ao, .16, .40, .50)
    v, fa, c = sculpt(f, lo, hi, step, paint, ao=(.1, .25, .55, 1.0)); M.add(v, fa, c, budget_mat)

def tree(H=5.4, seed=0, step=.055):
    """Forked trunk under four stacked cushions that lean the way the wind blows."""
    r = np.random.default_rng(seed); k = H / 5.4; M = Mesh(); j = lambda a: r.uniform(-a, a)
    spec = [((-.75, .10, 3.05), 1.35, .82, (-.24, -.14), 6), ((.95, -.15, 3.35), 1.25, .78, (.30, -.16), 5), ((.05, .55, 4.05), 1.35, .85, (.0, .10), 6), ((.25, -.10, 4.75), .95, .72, (.14, -.12), 5)]
    pads = []; tops = []
    for (x, y, z), R, h, t, n in spec:
        c = np.array([x + j(.15), y + j(.12), z + j(.10)]) * k; tops.append(c); pads.append((c, R * k, cushion(c, R * k, h * k, t, n, r.uniform(0, 6.28))))
    P = lambda *q: relax(resample(np.array(q) * k, 60), 25); L = [Limb(P((.10, 0, -.2), (.16, .02, 1.0), (-.02, .02, 2.0), (.05, .1, 3.2), (.1, .1, 4.4)), np.linspace(.34, .13, 60) * k + .20 * k * np.exp(-np.linspace(0, 1, 60) * 9), dress=flute(5, .22, 5))]
    for i in (0, 1): e = tops[i] / k; L.append(Limb(P((.02, .02, 1.75), (e[0] * .55, e[1] * .5, 2.35), (e[0], e[1], e[2])), np.linspace(.20, .10, 60) * k, dress=flute(4, .2, 4)))
    for i in range(4): a = i * 1.57 + .5 + j(.3); L.append(Limb(P((.1, 0, .45), (.1 + .45 * math.cos(a), .45 * math.sin(a), .12), (.1 + .85 * math.cos(a), .85 * math.sin(a), -.10)), np.linspace(.20, .07, 60) * k, ref=(0, 0, 1)))
    def f(p):
        d = L[0](p)
        for l in L[1:]: d = smin(d, l(p), .14 * k)
        return d
    def paint(p, n, edge, ao): return shade(lerp(col("trunk_dark"), col("trunk_light"), (smooth(-.5, .8, n[:, 1] * .5 - n[:, 0] * .5 + n[:, 2] * .4) * smooth(3.4 * k, 1.6 * k, p[:, 2]))[:, None]), edge, ao)
    v, fa, c = sculpt(f, np.array([-1.5, -1.3, -.15]) * k, np.array([1.7, 1.3, 4.6]) * k, .04 * k, paint, ao=(.06, .15, .3, .6)); M.add(v, fa, c, "bark")
    crown(M, pads, ("crown_dark", "crown_mid", "crown_light", "crown_tip"), step * k); return M

def shrub(size=1., seed=0, step=.03):
    """Two or three of the same cushions sitting on the ground."""
    r = np.random.default_rng(seed); M = Mesh(); pads = []
    for x, y, R, h, n in ((0, .1, 1.0, .85, 6), (.95, -.30, .62, .55, 5)):
        c = np.array([x, y, .20 * h]) * size; pads.append((c, R * size, cushion(c, R * size, h * size, (x * .2, -.12), n, r.uniform(0, 6.28), cut=.6)))
    crown(M, pads, ("shrub_dark", "shrub_mid", "shrub_light", "shrub_tip"), step * size); return M
