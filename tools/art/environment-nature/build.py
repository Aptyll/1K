"""Builds every piece once and caches it, so a change to one piece only rebuilds that piece."""
import hashlib, inspect, os, pickle, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
from concurrent.futures import ProcessPoolExecutor
CACHE = os.path.join(tempfile.gettempdir(), "environment-nature-cache")
def specs():
    import pieces as h
    return dict(tree_large=(h.crook, {}), tree_medium=(h.crook, dict(H=4.3, R=1.08, r0=.29, lean=.5, fronds=11, seed=2, roots=5)), tree_small=(h.crook, dict(H=2.5, R=.68, r0=.17, lean=.28, fronds=9, seed=6, roots=4)),
        boulder=(h.boulder, dict(size=(2.6, 2.0, 1.7), seed=11)), outcrop=(h.outcrop, {}), curb=(h.curb, {}), sprouts=(h.sprouts, dict(seed=1)), fern=(h.fernrose, dict(n=8, L=1.5, seed=1)), grass=(h.tuft, dict(n=11, seed=1)),
        roots=(h.seam, dict(seed=1)), lane=(h.lane_sheet, {}), yard=(h.yard_sheet, {}))
# game budgets in triangles; ground pieces are cut light to begin with
BUDGET = dict(tree_large=6500, tree_medium=4200, tree_small=2400, boulder=900, outcrop=1800, curb=1000, sprouts=1300, fern=1800, grass=260, roots=13000)
def light(o, k):
    """Reduce a built object to its game budget, in place."""
    import bpy
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); b = BUDGET.get(k)
    if b and n > b:
        bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; d = o.modifiers.new("d", "DECIMATE"); d.ratio = b / n; bpy.ops.object.modifier_apply(modifier="d"); o.data.validate(); bpy.context.scene.collection.objects.unlink(o)
    soften(o, UPWARD.get(k, .3 if b else 0)); return o
# How far normals lean towards the sky. The game's outline light is meant for units, and frosts leaves that turn edge-on.
UPWARD = dict(grass=.85, fern=.8, sprouts=.7, tree_large=.45, tree_medium=.45, tree_small=.45, curb=.5, roots=.4)
def soften(o, k):
    if not k: return
    import numpy as np
    me = o.data; n = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", n); n = n.reshape(-1, 3) * (1 - k) + np.array([0, 0, k])
    me.normals_split_custom_set((n / np.linalg.norm(n, axis=1, keepdims=True)).tolist())
def key(kw):
    return hashlib.md5((repr(kw) + "".join(open(os.path.join(HERE, f + ".py")).read() for f in ("palette", "sculpt", "pieces", "geo"))).encode()).hexdigest()[:12]
def one(n):
    f, kw = specs()[n]; os.makedirs(CACHE, exist_ok=True); p = f"{CACHE}/{n}.pkl"; k = key(kw)
    if os.path.exists(p):
        a = pickle.load(open(p, "rb"))
        if a[0] == k: return n, a[1], 0
    t = time.time(); m = f(**kw); pickle.dump((k, m), open(p, "wb")); return n, m, time.time() - t
def meshes(names=None):
    names = names or list(specs())
    with ProcessPoolExecutor(3) as ex: R = list(ex.map(one, names))
    print({n: round(t, 1) for n, _, t in R if t}, flush=True); M = {n: m for n, m, _ in R}
    import pieces as h
    if "lane" in M: s = M.pop("lane"); M.update({f"road_{'abc'[i]}": h.cut(s, 4 * i, 0, 4, 12, 12, 96, "moss") for i in range(3)})
    if "yard" in M: s = M.pop("yard"); M["yard"] = h.cut(s, 0, 0, 12, 12, 44, 44, "moss")
    return M
if __name__ == "__main__": meshes()
