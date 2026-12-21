"""The pieces of the nature side: curled trees, rocks, root curb, the grown road, moss yard, small plants and the root border."""
from sculpt import *
from geo import ball, leaf

def frond(M, base, d, up, L, W, droop=.4, lobes=6, dark="frond_dark", lite="frond_light", seed=0):
    """One fern frond: a single cut leaf with rounded lobes, a raised spine and a groove running out to each lobe."""
    d = unit(d); up = unit(np.asarray(up, float) - np.dot(up, d) * d); s = np.cross(d, up); nl = lobes * 5 + 3; t = np.linspace(0, 1, nl)
    th = droop * 1.9 * t ** 1.3 + 1.1 * t ** 6; dt = 1 / (nl - 1); X = np.r_[0, np.cumsum(np.cos(th[1:]) * dt)]; Z = -np.r_[0, np.cumsum(np.sin(th[1:]) * dt)]
    env = np.sin(np.pi * np.clip(t * .93 + .07, 0, 1) ** .72) ** .8; phase = (t * lobes) % 1; lob = np.where(t < 1, np.sin(np.pi * phase ** .75) ** .55, 0)
    U = np.array([-1, -.8, -.5, -.16, 0, .16, .5, .8, 1]); k = len(U); top = []; bot = []; ct = []; cb = []
    for i in range(nl):
        nn = np.cos(th[i]) * up + np.sin(th[i]) * d; tt = np.cos(th[i]) * d - np.sin(th[i]) * up; w = W / 2 * env[i]
        reach = np.where(np.abs(U) > .5, .52 + .48 * lob[i], 1); half = w * U * reach
        sweep = .30 * w * np.abs(U) ** 1.5  # lobes point forward
        lift = .34 * np.abs(half) - .10 * W * np.exp(-(U / .1) ** 2) * -(1 - .7 * t[i]) + .07 * W * env[i] * (lob[i] - .5) * np.minimum(np.abs(U) * 2, 1)
        c = np.asarray(base) + L * (X[i] * d + Z[i] * up)
        q = c + np.outer(half, s) + np.outer(sweep, tt) + np.outer(lift, nn); top.append(q); bot.append(q - np.outer(.06 * W * (1 - U ** 2) + .012 * W, nn))
        g = lerp(col(dark), col(lite), smooth(.0, .95, t[i]) * .85); cc = np.tile(g, (k, 1)) * (1 + .22 * (lob[i] - .55) * np.minimum(np.abs(U) * 2, 1))[:, None]
        cc[4] = lerp(g, col("leaf_rib"), .6 * (1 - .5 * t[i])); cc[[0, -1]] = lerp(cc[0], col(lite) * 1.15, .5); ct.append(cc); cb.append(cc * .55)
    n = nl * k; f = []
    for i in range(nl - 1):
        for j in range(k - 1): a, b, c, e = i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j; f += [(a, b, c, e), (n + e, n + c, n + b, n + a)]
        for j in (0, k - 1): a, e = i * k + j, (i + 1) * k + j; f.append((a, e, n + e, n + a))
    M.add(np.concatenate(top + bot), f, np.concatenate(ct + cb), "leaf")

def crook(H=6.4, R=1.55, r0=.42, lean=.7, turns=1.5, fronds=13, tilt=.22, seed=1, roots=6, step=None, fl=1.):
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
    n0 = len(M.v); ball(M, O, R * .17, col("frond_dark"), "leaf", 4); q = (M.v[-1] - O) / (R * .17); a_ = np.arctan2(q[:, 2], q[:, 0]) + 1.6 * q[:, 1]
    fold_ = np.abs(np.cos(2.5 * a_)) ** .6; M.v[-1] = O + q * (R * .17 * (.80 + .22 * fold_))[:, None] * [1, 1.15, 1]; M.c[-1] = lerp(col("frond_dark"), col("frond_light"), (.15 + .6 * fold_)[:, None])
    for y in (-1, 1):
        t = np.linspace(0, 1, 30); ang = 2.6 + 3.6 * t; rr = R * (.245 + .05 * (1 - t)); st = (1 - t)[:, None] ** 2
        Q = O + np.c_[rr * np.cos(ang) , y * R * .17 * np.sin(np.pi * np.clip(t * 1.1, 0, 1)), rr * np.sin(ang)]; Q = Q * (1 - st) + end * st
        from geo import tube; tube(M, Q, np.maximum(rad[-1] * .55 * (1 - t) ** .7, .012 * R), lambda u, a: np.tile(lerp(col("bark_tip"), col("belly"), u), (len(a), 1)), seg=9)
    # crest of cut fronds: one deliberate rhythm, long at the shoulder and tight at the curl
    for j, u in enumerate(np.linspace(.33, .90, fronds)):
        i = int(u * (len(P) - 1)); ce = np.array([c[0], P[i][1], c[2]]); out = unit(P[i] - ce) if u > .48 else unit(lerp([-1., 0, .15], unit(P[i] - ce), smooth(.33, .48, u)))
        size = fl * R * (1.15 * np.exp(-((u - .47) / .19) ** 2) + .26)
        for sg in (-1, 1):
            d = out * .72 + np.array([0, sg * .66, 0]) - T[i] * .42
            frond(M, P[i] + out * rad[i] * .55 + np.array([0, sg * rad[i] * .3, 0]), d, unit(T[i] + out * .35), size, size * .46, droop=.42, lobes=6 if size > .8 * R else 5 if size > .5 * R else 4)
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
        wob = .05 * np.sin(q[:, 2] * 5 + seed) + .03 * np.sin(q[:, 2] * 11); d = d + .07 * m * np.exp(-((q @ cr - co_ - wob) / .055) ** 2) * smooth(-.4, .4, z)
        return d + .012 * m * noise(q, 7, seed)
    def f(p):
        q = p / h; d = base(p); e = .02 * m; up = (base(p + [0, 0, e]) - d) / e
        k_ = moss * smooth(.62, .95, up + .3 * noise(q, 2.6, seed + 1) + .5 * (q[:, 2] - .45)); return smax(d - .05 * m * k_, -(p[:, 2] + .55 * h[2]), .02)
    def paint(p, n, edge, ao):
        q = p / h; g = lerp(col("stone_dark"), col("stone_light"), np.clip(.35 + .28 * q[:, 2] + .32 * n[:, 2], 0, 1)[:, None]); z = q @ k; j = np.floor((z + 1) * layers / 1.7); g = g * (1 + .10 * np.sin(j * 2.4 + seed))[:, None]
        e = .02 * m; up = (base(p + [0, 0, e]) - base(p)) / e; k_ = moss * smooth(.68, .86, up + .3 * noise(q, 2.6, seed + 1) + .5 * (q[:, 2] - .45))
        ms = lerp(col("moss_dark"), col("moss_light"), np.clip(.35 + .5 * n[:, 2] + .25 * noise(q, 4, seed), 0, 1)[:, None]); return shade(lerp(g, ms, k_[:, None]), edge, ao, .5, .6)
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
    v, fa, co = sculpt(f, (-2.2, -.5, -.12), (2.2, .5, .68), step, paint, ao=(.04, .1, .2, .4), crop=8); M = Mesh(); M.add(v, fa, co, "bark"); M.add([[-2, -.58, -.07], [2, -.58, -.07], [2, .58, -.07], [-2, .58, -.07]], [(3, 2, 1, 0)], col("ground") * .6, "moss"); M.open = True; return M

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
    """Thick moss that has grown in overlapping blankets: a few broad steps with soft rolled lips."""
    g = np.arange(n) * L / n; X, Y = np.meshgrid(g, g); P = lambda f, s: pnoise(X, Y, L, f, s); q = P(2, seed) + .22 * P(4, seed + 1); h = np.zeros(X.shape); lv = np.zeros(X.shape)
    for z, a in ((-.30, .05), (.75, .06)):
        t = np.clip((q - z) / .7, 0, 1); k = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1)); h += a * k; lv += k
    h = gaussian_filter(np.pad(h, 8, mode="wrap"), .9)[8:-8, 8:-8] - .06; w = np.pad(h, 16, mode="wrap"); un = lambda A_: A_[16:-16, 16:-16]; lap = un(w - gaussian_filter(w, 3)) / .035; br = un(w - gaussian_filter(w, 7)) / .06
    c = lerp(col("ground"), col("ground_hi"), np.clip(.38 + .13 * lv + .16 * P(4, 7) + .06 * P(9, 8), 0, 1)[..., None]); return h, shade(c.reshape(-1, 3), np.clip(lap.ravel(), -1, 1), np.clip(1 + br.ravel() * .5, 0, 1), .22, .20, .4).reshape(*X.shape, 3), L, n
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
        tube(M, P @ R.T + o, h * (.062 - .034 * s + .03 * np.exp(-s * 12)), lambda t, an: np.tile(lerp(col("frond_dark"), col("frond_light"), smooth(.1, .9, t)), (len(an), 1)) * (1 + .14 * np.cos(4 * an))[:, None], "leaf", seg=9, ref=R @ [0, 1, 0], ridge=.07, lobes=4)
        for g in (0, 2.2, 4.3): d = np.array([math.cos(g + j), math.sin(g + j), .8]); leaf(M, o, d, (0, 0, 1), h * .5, h * .2, droop=.8, fold=.3, dark="frond_dark", lite="frond_light", nl=8)
    return M

def fernrose(n=9, L=1.6, seed=0):
    """Ground rosette of cut fronds."""
    r = np.random.default_rng(seed); M = Mesh()
    for ring, (m, e, k) in enumerate([(n, .42, 1.), (n - 3, .95, .74)]):
        for j in range(m): a = 2 * np.pi * (j + .5 * ring + r.uniform(-.14, .14)) / m; frond(M, np.array([math.cos(a), math.sin(a), 0]) * .08 * L, (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)), (0, 0, 1), L * k * r.uniform(.88, 1.1), L * .44 * k, droop=.72, lobes=6, dark="leaf_dark", lite="leaf_light")
    return M

def _bark(limbs, k, lim, lo, hi, step, mossy=.55, cutz=-.2):
    def f(p):
        d = limbs[0](p)
        for l in limbs[1:]: d = smin(d, l(p), k)
        return smax(d, -(p[:, 2] - cutz), .02)
    def paint(p, n, edge, ao):
        g = lerp(col("bark_dark"), col("bark_light"), np.clip(.3 + p[:, 2] / lim * .6, 0, 1)[:, None]); m = smooth(mossy, mossy + .3, n[:, 2] + .35 * noise(p, 2.0, 3)); return shade(lerp(g, lerp(col("moss_dark"), col("moss_light"), np.clip(n[:, 2], 0, 1)[:, None]), m[:, None] * .92), edge, ao)
    return sculpt(f, lo, hi, step, paint, sm=.45)

def tuft(n=15, H=.42, seed=0):
    """Short broad grass, a shade lighter than the moss it grows from. Planted in drifts, never evenly."""
    r = np.random.default_rng(seed); M = Mesh()
    for j in range(n):
        a = 2.4 * j; q = .24 * (j / n) ** .5; o = np.array([math.cos(a), math.sin(a), 0]); e = 1.45 - 1.6 * q - r.uniform(0, .2); d = o * math.cos(e) + np.array([0, 0, math.sin(e)])
        leaf(M, o * q - [0, 0, .03], d, o * -math.sin(e) + np.array([0, 0, math.cos(e)]) if False else np.array([0, 0, 1]) - o * .3, H * r.uniform(.65, 1.1), H * .26, droop=.34, fold=.25, dark="ground", lite="grass_tip", rib="grass_tip", nl=6, peak=.3)
    return M

def seam(seed=0):
    """The growing border, 12 m wide. The road's own roots run on past x = 0, split, thin out and grip the machine paving; moss only skins them."""
    r = np.random.default_rng(seed); L = []; K = []; WID = []; t = np.linspace(0, 1, 70)
    for i, (y0, wd) in enumerate(zip(STRAND_MID, STRANDS)):
        long = [1.7, 2.9, 1.3, 3.3, 2.0, 1.4, 2.6][(i + 3 * seed) % 7]
        for j, off in enumerate((-.30, .02, .31)):
            if j != 1 and r.random() < .42: continue
            ln = long * (1 if j == 1 else r.uniform(.30, .80)); r0 = (.27 if j == 1 else .17) * r.uniform(.9, 1.1); sg = r.choice([-1, 1]); y1 = y0 + off * wd; curl = j == 1 and ln > 1.6
            y = y1 + (off * 1.1 * t ** 1.6 + sg * .16 * np.sin(t * 5.5 + i) * t) * min(ln, 1.6); x = 1.5 - (ln + 1.5) * t; on = smooth(.0, .55, (1.5 - x) / 1.5 * .6)
            z = -r0 * 1.35 + r0 * 1.75 * on + .10 * r0 * np.sin(t * 13 + j) * on - r0 * .55 * t ** 3
            Q = np.c_[x, y, z]; rad = r0 * (1.12 - (.62 if curl else .92) * t ** 1.15)
            if curl:
                ph = np.linspace(0, 7.5, 50); R0 = r0 * 1.7; q = R0 * np.exp(-.17 * ph); T = unit((Q[-1] - Q[-5]) * [1, 1, 0]); S = np.array([-T[1], T[0], 0]) * sg
                E = Q[-1] + np.outer(q * np.sin(ph), T) + np.outer(R0 - q * np.cos(ph), S); Q = relax(np.r_[Q, E[1:]], 4); rad = np.r_[rad, rad[-1] * (1 - .6 * np.linspace(0, 1, 49))]
            L.append(Limb(Q, np.maximum(rad, .022), ref=(0, 0, 1), dress=flute(5, .22, 12)))
            m = Q[:70]; K.append(m[:, :2]); WID.append(.62 * wd * smooth(-1.1, 1.0, m[:, 0]) * (.5 if j != 1 else 1) + .10 * (1 - t))
            for k in r.choice(np.arange(26, 60), 2 if j == 1 else 1, replace=False):  # rootlets leave forwards, like fingers
                t2 = np.linspace(0, 1, 30); T2 = unit((Q[k + 2] - Q[k]) * [1, 1, 0]); S2 = np.array([-T2[1], T2[0], 0]) * r.choice([-1, 1]); l2 = r.uniform(.45, .95)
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
        g = lerp(col("bark_dark"), col("bark_light"), np.clip(.40 + 1.6 * p[:, 2], 0, 1)[:, None]); near = smooth(-.10, .02, -skin(p)) * smooth(.16, .05, p[:, 2]); m = np.maximum(near, smooth(.70, .95, n[:, 2] + .45 * noise(p, 2.4, 6)) * smooth(-1.6, .6, p[:, 0]))
        ms = lerp(lerp(col("moss_dark"), col("moss_light"), .55), lerp(col("flag_dark"), col("flag_light"), .55), smooth(.0, .8, p[:, 0])[:, None]); m = np.maximum(m, smooth(.45, 1.0, p[:, 0])); q = smooth(1.1, .5, p[:, 0]); return shade(lerp(g, ms, m[:, None]), edge * q, 1 - (1 - ao) * q, .3, .5, .5)
    lo = np.min([l.P.min(0) for l in L], 0) - .3; hi = np.array([1.45, 6., .62]); lo[1] = -6.; lo[2] = -.055
    v, fa, c = sculpt(f, lo, hi, .042, paint, ao=(.04, .1, .2, .35)); keep = ~((v[fa][:, :, 2] < -.034).all(1)); M = Mesh(); M.add(v, fa[keep], c, "moss"); M.open = True; return M

def outcrop(seed=31):
    M = boulder((1.7, 1.4, 4.4), seed, layers=6); boulder((1.4, 1.2, 2.3), seed + 3, layers=4, M=M, pos=(1.05, -.25, 0)); boulder((1.1, 1.0, 1.0), seed + 5, layers=2, M=M, pos=(-.95, -.55, 0)); return M
