"""Shared benchmark scene: both sides on one stretch of lane.

  python benchmark.py OUT.png [--view game|hero] [--role tank|runner|shooter|giant|all] [--only SLOT ...]
                      [--local SLOT=PATH ...] [--scale 100] [--samples 64] [--no-check]

Needs `pip install bpy==5.3.1 pillow` (Python 3.13). Pieces are read from ../pieces/<slot>/piece.blend
or piece.glb. A missing piece is replaced by a plain stand-in, so nobody waits for anybody.
--local tests a piece on your own disk before you publish it. Use --scale 50 for quick looks (about 15 seconds).
Judge the printed numbers on the game view only.
Besides OUT.png it writes OUT_check.png and prints readability numbers.
"""
import argparse, json, math, os, sys, tempfile
import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
PIECES = os.environ.get("BENCHMARK_PIECES", os.path.join(HERE, "..", "pieces"))

# Everything shared by all threads. Change it only through the art direction thread.
CAMERA = {
    "game": {"target": (0, 1.5, .6), "pitch": 48, "yaw": 0, "hfov": 30, "width": 48},
    "hero": {"target": (0, .4, 1.9), "pitch": 11, "yaw": -14, "hfov": 42, "width": 14},
}
LIGHT = {  # sun angles: elevation above the ground, azimuth the light comes FROM (0 = +X, 90 = +Y, 270 = camera)
    "key":  {"elevation": 50, "azimuth": 235, "strength": 4.2, "color": "#FFF1DC", "softness": 3},
    "rim":  {"elevation": 35, "azimuth": 70, "strength": 1.3, "color": "#BFD4FF", "softness": 8, "shadow": False},
    "sky":  {"color": "#B4C2D6", "strength": .6},
    "exposure": 0.0,
}
PALETTE = {
    "robot_shell": "#EAE7EF", "robot_frame": "#23242F", "robot_paint": "#D9601F", "robot_glow": "#FFA12B",
    "nature_body": "#35B07A", "nature_wood": "#4A2A3C", "nature_tip": "#DDEFA0", "nature_glow": "#FF4FA8",
    "robot_ground": "#4B535E", "nature_ground": "#454F42",
}
# slot: (x, y, yaw). Units are modelled facing -Y; the yaw turns them down the lane, 25 degrees towards the camera.
UNIT_PLACE = {"robot": (-1, 65), "nature": (1, -65)}  # direction from the border, yaw
ROLE_PLACE = {"tank": (3.4, 0), "runner": (6.2, -3.6), "shooter": (8.6, 2.6), "giant": (13.2, -.6)}  # distance from the border, y
FORMER = {"robot-tank": "robot-hero", "nature-tank": "nature-B"}  # slot names used before the roster was agreed
PLACE = {"lane-robot": (0, 0, 0), "lane-nature": (0, 0, 0), "backdrop": (0, 0, 0), "frontline": (0, 0, 0),
         "landmark-robot": (-12, 10.5, 0), "landmark-nature": (12, 10.5, 0)}


def lin(h):
    c = [int(h.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


def material(name, color, rough=.6, glow=0.0):
    m = bpy.data.materials.new("standin-" + name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(color)
    b.inputs["Roughness"].default_value = rough
    if glow:
        b.inputs["Emission Color"].default_value = lin(color)
        b.inputs["Emission Strength"].default_value = glow
    return m


# ---------------------------------------------------------------- stand-ins (deliberately plain)
def block(col, mat, size, loc, rot=(0, 0, 0), top=1.0, bevel=.06):
    sx, sy, sz = (s / 2 for s in size)
    v = [(x * sx * k, y * sy * k, z * sz) for z, k in ((-1, 1), (1, top)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new("standin")
    me.from_pydata(v, [], f)
    me.materials.append(mat)
    o = bpy.data.objects.new("standin", me)
    o.location, o.rotation_euler = loc, [math.radians(a) for a in rot]
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments = bevel, 3
    col.objects.link(o)


def standin(slot, col, M):
    if slot == "robot":  # upright and square: wide shoulders, big shield, leaning into the lane
        for s in (-1, 1):
            block(col, M["robot_frame"], (.42, .55, .9), (s * .42, 0, .45), top=.8)
            block(col, M["robot_shell"], (.62, .8, .6), (s * .95, 0, 1.95), (0, s * 14, 0), .75, .12)
        block(col, M["robot_shell"], (1.3, .85, 1.15), (0, 0, 1.55), (8, 0, 0), 1.12, .14)
        block(col, M["robot_paint"], (.5, .5, .4), (0, -.25, 2.35), top=.7, bevel=.1)
        block(col, M["robot_glow"], (.36, .08, .1), (0, -.5, 2.35), bevel=.02)
        block(col, M["robot_shell"], (1.7, .2, 1.9), (0, -1.0, 1.15), (-6, 0, 0), .86, .1)
        block(col, M["robot_glow"], (.9, .06, .14), (0, -1.14, 1.5), (-6, 0, 0), bevel=.02)
    elif slot == "nature":  # low and curved: long back, head down, crest that points where it charges
        for x, y in ((-.55, -.7), (.55, -.7), (-.6, .9), (.6, .9)):
            block(col, M["nature_wood"], (.42, .5, 1.0), (x, y, .5), top=1.25, bevel=.15)
        for i, (y, z, w, h) in enumerate(((-.6, 1.55, 1.5, 1.3), (.25, 1.5, 1.6, 1.2), (1.05, 1.25, 1.2, .95))):
            block(col, M["nature_body"], (w, 1.1, h), (0, y, z), (-10 + i * 12, 0, 0), .55, .3)
        block(col, M["nature_wood"], (.95, .9, .75), (0, -1.5, 1.05), (24, 0, 0), .8, .2)
        for s in (-1, 1):
            block(col, M["nature_tip"], (.26, 1.3, .26), (s * .62, -1.95, 1.35), (28, 0, s * 16), .3, .1)
        block(col, M["nature_glow"], (.4, 1.5, .3), (0, .1, 2.12), (4, 0, 0), .3, .12)
    elif slot in ("lane-robot", "lane-nature"):
        side = slot.split("-")[1]
        s = -1 if side == "robot" else 1
        for i in range(6):
            for y in (-4, 0, 4):
                block(col, M[side + "_ground"], (3.96, 3.96, .4), (s * (2 + 4 * i), y, -.2), bevel=.03)
            for t in (-1, 1):
                block(col, M[side + "_edge"], (3.96, 1, .55), (s * (2 + 4 * i), t * 6.5, -.1), bevel=.08)
        for t in (-1, 1):
            block(col, M[side + "_yard"], (40, 24, .4), (s * 20, t * 19, -.22), bevel=.0)
    elif slot == "landmark-robot":
        block(col, M["robot_shell"], (5, 4, 4), (0, 0, 2), top=.8, bevel=.3)
        block(col, M["robot_paint"], (2.4, .3, 2.6), (0, -2.0, 1.3), bevel=.08)
    elif slot == "landmark-nature":
        for x, z, lean, h in ((-1.3, 1.6, 24, 3.6), (1.5, 1.3, -22, 3.0)):  # two leaning trunks that meet in an arch
            block(col, M["nature_wood"], (1.1, 1.3, h), (x, 0, z), (0, lean, 0), .6, .3)
        for x, z, lean in ((-1.5, 3.3, -38), (.2, 3.9, 0), (1.8, 3.2, 40)):
            block(col, M["nature_body"], (2.0, 2.6, .7), (x, 0, z), (0, lean, 0), .55, .25)


# ---------------------------------------------------------------- pieces
def load(path, slot):
    """Return a collection holding the published piece. Lights, cameras and worlds in it are ignored."""
    col = bpy.data.collections.new(slot)
    if path.endswith(".blend"):
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            name = next((n for n in (slot, FORMER.get(slot)) if n in src.collections), None)
            if not name:
                sys.exit("%s must contain a collection named '%s' (found %s)" % (path, slot, list(src.collections)))
            dst.collections = [name]
        col = dst.collections[0]
    else:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        for o in set(bpy.data.objects) - before:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            col.objects.link(o)
    for o in list(col.all_objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o)
    return col


def find(slot, local):
    for p in ([local[slot]] if slot in local else [os.path.join(PIECES, n, "piece" + e) for n in (slot, FORMER.get(slot, slot)) for e in (".blend", ".glb")]):
        if os.path.exists(p):
            return p
    if slot in local:
        sys.exit("No file at " + local[slot])


def place(sc, col, x, y, yaw):
    e = bpy.data.objects.new("slot-" + col.name, None)
    e.instance_type, e.instance_collection = "COLLECTION", col
    e.location, e.rotation_euler = (x, y, 0), (0, 0, math.radians(yaw))
    sc.collection.objects.link(e)


def sun(sc, name, d):
    l = bpy.data.lights.new(name, "SUN")
    l.energy, l.color, l.angle = d["strength"], lin(d["color"])[:3], math.radians(d["softness"])
    l.use_shadow = d.get("shadow", True)
    o = bpy.data.objects.new(name, l)
    e, a = math.radians(d["elevation"]), math.radians(d["azimuth"])
    o.rotation_euler = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))).to_track_quat("Z", "Y").to_euler()
    sc.collection.objects.link(o)


def camera(sc, v):
    cam = bpy.data.cameras.new("cam")
    o = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(o)
    sc.camera = o
    cam.angle, cam.clip_end = math.radians(v["hfov"]), 1000
    d = v["width"] / 2 / math.tan(cam.angle / 2)
    p, y = math.radians(v["pitch"]), math.radians(v["yaw"])
    back = Vector((-math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    o.location = Vector(v["target"]) + back * d
    o.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()


# ---------------------------------------------------------------- readability check
def set_materials(col, mat):
    for o in col.all_objects:
        for s in getattr(o, "material_slots", ()):
            s.material = mat
        if o.type == "MESH" and not o.material_slots:
            o.data.materials.append(mat)


def flat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e, out = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
    e.inputs[0].default_value = (*rgb, 1)
    nt.links.new(e.outputs[0], out.inputs[0])
    return m


def lightness(rgb):  # sRGB 0..255 to CIE L*
    c = rgb.astype(np.float32) / 255
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    y = c @ np.array([.2126, .7152, .0722], np.float32)
    return np.where(y > .008856, 116 * np.cbrt(y) - 16, 903.3 * y)


def deuter(rgb):  # Machado 2009, severity 1.0, in linear light
    c = rgb.astype(np.float32) / 255
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    c = np.clip(c @ np.array([[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.011820, .042940, .968881]], np.float32).T, 0, 1)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    return (c * 255).astype(np.uint8)


def dilate(m, n):
    for _ in range(n):
        p = m.copy()
        p[1:] |= m[:-1]; p[:-1] |= m[1:]; p[:, 1:] |= m[:, :-1]; p[:, :-1] |= m[:, 1:]
        m = p
    return m


def check(img, mask, out):
    a, k = np.asarray(img), np.asarray(mask)
    L = lightness(a)
    sil = np.full(a.shape, 235, np.uint8)
    for name, ch, ink in (("robot", 0, (201, 88, 20)), ("nature", 1, (150, 30, 95))):
        u = (k[..., ch] > 128) & (k[..., 1 - ch] < 128)
        sil[u] = ink
        if not u.any():
            print("%s: not visible" % name)
            continue
        near = dilate(u, 3)
        rim = dilate(near, max(6, a.shape[1] // 120)) & ~near & (k.max(-1) < 60)
        dl = float(np.median(L[u]) - np.median(L[rim]))
        inside = u & (dilate(~u, 4))
        edge = np.abs(L[inside] - np.median(L[rim])) > 12
        print("%s: median lightness %.0f, ground %.0f, difference %+.0f, outline separated %.0f%%  %s"
              % (name, np.median(L[u]), np.median(L[rim]), dl, 100 * edge.mean(),
                 "OK" if abs(dl) >= 15 and edge.mean() >= .7 else "WEAK"))
    W, H = a.shape[1] // 2, a.shape[0] // 2
    grey = np.repeat(np.clip(L * 2.55, 0, 255).astype(np.uint8)[..., None], 3, 2)
    small = img.resize((a.shape[1] // 5, a.shape[0] // 5), Image.LANCZOS)
    sheet = Image.new("RGB", (W * 2, H * 2 + 28 * 2), (24, 24, 28))
    dr = ImageDraw.Draw(sheet)
    thumb = Image.new("RGB", (W, H), (24, 24, 28))
    thumb.paste(small, ((W - small.width) // 2, (H - small.height) // 2))
    for i, (t, im) in enumerate((("Light and dark only", Image.fromarray(grey)), ("Silhouettes", Image.fromarray(sil)),
                                 ("Red-green colorblind", Image.fromarray(deuter(a))), ("Thumbnail size", thumb))):
        x, y = (i % 2) * W, (i // 2) * (H + 28)
        dr.text((x + 10, y + 8), t, fill=(230, 230, 230))
        sheet.paste(im.resize((W, H), Image.LANCZOS) if im is not thumb else im, (x, y + 28))
    sheet.save(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out")
    ap.add_argument("--view", default="game", choices=CAMERA)
    ap.add_argument("--role", default="tank", choices=(*ROLE_PLACE, "all"), help="all shows every published unit")
    ap.add_argument("--only", nargs="*", help="load only these published pieces, stand-ins elsewhere")
    ap.add_argument("--local", nargs="*", default=[])
    ap.add_argument("--scale", type=int, default=100)
    ap.add_argument("--samples", type=int, default=32)
    ap.add_argument("--no-check", action="store_true")
    a = ap.parse_args()
    local = dict(s.split("=", 1) for s in a.local)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    light = json.loads(json.dumps(LIGHT))
    lj = local.get("light", os.path.join(PIECES, "light", "light.json"))
    if os.path.exists(lj) and (a.only is None or "light" in a.only or "light" in local):
        for k, v in json.load(open(lj)).items():
            light[k].update(v) if isinstance(v, dict) else light.__setitem__(k, v)
    w = bpy.data.worlds.new("sky")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = lin(light["sky"]["color"])
    w.node_tree.nodes["Background"].inputs[1].default_value = light["sky"]["strength"]
    sc.world = w
    sun(sc, "key", light["key"])
    sun(sc, "rim", light["rim"])
    camera(sc, CAMERA[a.view])

    M = {k: material(k, v, glow=1.6 if k.endswith("glow") else 0) for k, v in PALETTE.items()}
    M["robot_edge"], M["robot_yard"] = material("re", "#6B737C"), material("ry", "#59605F")
    M["nature_edge"], M["nature_yard"] = material("ne", "#3B4636"), material("ny", "#3F4C38")
    units = {"robot": [], "nature": []}
    roles = list(ROLE_PLACE) if a.role == "all" else [a.role]
    for slot in ["%s-%s" % (side, role) for side in UNIT_PLACE for role in roles] + list(PLACE):
        side, _, role = slot.partition("-")
        unit = side in UNIT_PLACE
        p = find(slot, local) if (a.only is None or slot in a.only or slot in local) else None
        if unit and not p and a.role == "all":
            continue
        if p:
            col = load(p, slot)
        else:
            col = bpy.data.collections.new(slot)
            standin(side if unit else slot, col, M)
        print("%-16s %s" % (slot, os.path.relpath(p) if p else "stand-in"))
        if unit:
            (sign, yaw), (x, y) = UNIT_PLACE[side], ROLE_PLACE["tank" if len(roles) == 1 else role]
            place(sc, col, sign * x, y, yaw)
            units[side].append(col)
        else:
            place(sc, col, *PLACE[slot])

    r = sc.render
    r.engine, r.resolution_x, r.resolution_y, r.resolution_percentage = "CYCLES", 1920, 1080, a.scale
    c = sc.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold, c.use_denoising = a.samples, True, .02, True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces = 6, 2, 3, 4
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.exposure = light["exposure"]
    r.image_settings.file_format = "PNG"
    r.filepath = os.path.abspath(a.out)
    bpy.ops.render.render(write_still=True)
    if a.no_check:
        return
    # second, cheap render: flat red robot, flat green nature creature, everything else black
    img = Image.open(a.out).convert("RGB")
    black = flat("mask-black", (0, 0, 0))
    for col in bpy.data.collections:
        set_materials(col, black)
    for side, rgb in (("robot", (1, 0, 0)), ("nature", (0, 1, 0))):
        mask = flat("mask-" + side, rgb)
        for col in units[side]:
            set_materials(col, mask)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0
    c.samples, c.use_denoising = 4, False
    sc.view_settings.view_transform, sc.view_settings.exposure = "Standard", 0
    r.filepath = os.path.join(tempfile.gettempdir(), "mask_%d.png" % os.getpid())
    bpy.ops.render.render(write_still=True)
    check(img, Image.open(r.filepath).convert("RGB"), os.path.splitext(a.out)[0] + "_check.png")
    os.remove(r.filepath)


main()
