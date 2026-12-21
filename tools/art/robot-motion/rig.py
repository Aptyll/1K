"""Builds the stand-in robot in Blender: one armature, one mesh per joint.

Each part follows exactly one bone, so the robot can be drawn in large numbers
cheaply and any finished robot model can replace it by reusing the bone names.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import motion

COLORS = {
    #            colour                 metal  rough  coat
    "shell":    ((0.80, 0.78, 0.74), 0.0, 0.38, 0.35),
    "accent":   ((0.80, 0.115, 0.008), 0.0, 0.42, 0.12),
    "graphite": ((0.040, 0.046, 0.058), 0.35, 0.46, 0.0),
    "steel":    ((0.52, 0.54, 0.57), 1.0, 0.27, 0.0),
}
GLOW = {"eye": (1.0, 0.36, 0.03), "heat": (1.0, 0.13, 0.008)}


def materials(live_glow=True):
    mats = {}
    for name, (col, metal, rough, coat) in COLORS.items():
        m = bpy.data.materials.new("robot_" + name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*col, 1)
        b.inputs["Metallic"].default_value = metal
        b.inputs["Roughness"].default_value = rough
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.12
        mats[name] = m
    for name, col in GLOW.items():
        m = bpy.data.materials.new("robot_glow_" + name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (0.05, 0.02, 0.01, 1)
        b.inputs["Roughness"].default_value = 0.3
        b.inputs["Emission Color"].default_value = (*col, 1)
        b.inputs["Emission Strength"].default_value = 2.2
        if live_glow:
            # Brightness comes from each object's own colour alpha, so many
            # robots can share one material and still flare separately.
            nt = m.node_tree
            info = nt.nodes.new("ShaderNodeObjectInfo")
            gain = nt.nodes.new("ShaderNodeMath")
            gain.operation = "MULTIPLY"
            gain.inputs[1].default_value = 2.2
            nt.links.new(info.outputs["Alpha"], gain.inputs[0])
            nt.links.new(gain.outputs[0], b.inputs["Emission Strength"])
        mats[name] = m
    return mats


class Part:
    """Collects lofted forms for one joint, in world rest coordinates."""

    def __init__(self):
        self.v, self.f, self.m, self.names = [], [], [], []

    def slot(self, name):
        if name not in self.names:
            self.names.append(name)
        return self.names.index(name)

    def loft(self, origin, axis, up, sections, mat="shell", n=48):
        """Sweeps superellipse sections along an axis.

        section: (along, half_width, half_height[, squareness, shift_w, shift_h, material])
        The material applies from this section to the next one.
        """
        a = Vector(axis).normalized()
        h = Vector(up)
        h = (h - a * h.dot(a)).normalized()
        w = h.cross(a)
        o = Vector(origin)
        rings, mats = [], []
        for s in sections:
            s = list(s) + [2.0, 0.0, 0.0, None][len(s) - 3:]
            along, hw, hh, sq, dw, dh, mt = s
            ring = []
            for i in range(n):
                th = 2 * math.pi * i / n
                c, si = math.cos(th), math.sin(th)
                x = math.copysign(abs(c) ** (2 / sq), c) * hw + dw
                y = math.copysign(abs(si) ** (2 / sq), si) * hh + dh
                ring.append(len(self.v))
                self.v.append(o + a * along + w * x + h * y)
            rings.append(ring)
            mats.append(self.slot(mt or mat))
        for r0, r1, m in zip(rings, rings[1:], mats):
            for i in range(n):
                j = (i + 1) % n
                self.f.append((r0[i], r0[j], r1[j], r1[i]))
                self.m.append(m)
        self.f.append(tuple(reversed(rings[0])))
        self.m.append(mats[0])
        self.f.append(tuple(rings[-1]))
        self.m.append(mats[-2] if len(mats) > 1 else mats[-1])

    def capsule(self, p0, p1, r, mat="graphite", r1=None, n=32):
        p0, p1 = Vector(p0), Vector(p1)
        r1 = r if r1 is None else r1
        d = p1 - p0
        L = d.length
        up = (0, 0, 1) if abs(d.normalized().z) < 0.9 else (1, 0, 0)
        sec = [(-r * math.cos(k * math.pi / 14), r * math.sin(k * math.pi / 14) + 1e-4, r * math.sin(k * math.pi / 14) + 1e-4) for k in range(8)]
        sec += [(L + r1 * math.sin(k * math.pi / 14), r1 * math.cos(k * math.pi / 14) + 1e-4, r1 * math.cos(k * math.pi / 14) + 1e-4) for k in range(8)]
        self.loft(p0, d, up, sec, mat, n)

    def disc(self, c, axis, r, half, mat="graphite", bevel=0.02, inner=None):
        """A machined disc: rounded rim, optional coloured centre cap."""
        b = min(bevel, half * 0.9)
        s = [(-half, r - b, r - b), (-half + b * 0.3, r - b * 0.3, r - b * 0.3), (-half + b, r, r),
             (half - b, r, r), (half - b * 0.3, r - b * 0.3, r - b * 0.3), (half, r - b, r - b)]
        if inner:
            q = r * 0.62
            s += [(half, q + 0.012, q + 0.012), (half - 0.018, q, q, 2, 0, 0, inner), (half - 0.012, q * 0.92, q * 0.92, 2, 0, 0, inner), (half + 0.004, q * 0.5, q * 0.5, 2, 0, 0, inner), (half + 0.006, 0.002, 0.002, 2, 0, 0, inner)]
        up = (0, 0, 1) if abs(axis[2]) < 0.9 else (1, 0, 0)
        self.loft(c, axis, up, s, mat, 48)

    def build(self, name, mats, origin):
        me = bpy.data.meshes.new(name)
        o = Vector(origin)
        me.from_pydata([v - o for v in self.v], [], self.f)
        for nm in self.names:
            me.materials.append(mats[nm])
        me.polygons.foreach_set("material_index", self.m)
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.shade_auto_smooth(angle=math.radians(38)) if hasattr(me, "shade_auto_smooth") else me.shade_smooth()
        if hasattr(me, "set_sharp_from_angle"):
            me.set_sharp_from_angle(angle=math.radians(38))
        return ob


def smooth(keys, per=5):
    """Catmull-Rom between hand-placed sections, for sculpted curvature.

    Repeat a section to put a crisp edge there.
    """
    ks = [list(k) + [2.0, 0.0, 0.0][len(k) - 3:] for k in keys]
    out = []
    for i in range(len(ks) - 1):
        p0, p1, p2, p3 = (np.array(ks[max(0, min(len(ks) - 1, i + d))], float) for d in (-1, 0, 1, 2))
        if np.allclose(p1, p2):
            continue
        if np.allclose(p0, p1):
            p0 = 2 * p1 - p2
        if np.allclose(p2, p3):
            p3 = 2 * p2 - p1
        for j in range(per):
            u = j / per
            q = 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3)
            q[1:3] = np.maximum(q[1:3], 0.002)
            out.append(tuple(q))
    out.append(tuple(ks[-1]))
    return out


def seam(sections, at, depth=0.012, width=0.010, mat="graphite"):
    """Cuts a dark panel line across a loft at a given distance along it."""
    out = []
    for s0, s1 in zip(sections, sections[1:]):
        out.append(s0)
        if s0[0] < at <= s1[0]:
            u = (at - s0[0]) / (s1[0] - s0[0])
            q = [a + (b - a) * u for a, b in zip(s0[:6], s1[:6])]
            g = [q[0], q[1] - depth, q[2] - depth, *q[3:6]]
            h = width / 2
            out += [(q[0] - h, *q[1:]), (g[0] - h * 0.6, *g[1:], mat), (g[0] + h * 0.6, *g[1:]), (q[0] + h, *q[1:])]
    out.append(sections[-1])
    return out


def paint(sections, start, end, mat):
    return [(*s[:6], mat) if start <= s[0] < end and (len(s) < 7 or s[6] is None) else s for s in sections]


def parts():
    P = {j: Part() for j in motion.JOINTS if j != "root"}
    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)

    # --- pelvis: a dark cradle that leaves a clear gap under the big torso
    p = P["pelvis"]
    p.loft((0, 0, 0.74), Z, X, smooth([(0, .10, .10, 3), (.05, .19, .15, 3), (.14, .22, .17, 3), (.22, .15, .14, 2.4), (.30, .13, .13, 2)]), "graphite")
    for s in (1, -1):
        p.disc((0, s * .20, .86), (0, s, 0), .115, .055, "graphite")
    p = P["skirt"]
    p.loft((.215, 0, .94), (-.05, 0, -1), X, smooth([(-.02, .12, .015, 4), (.02, .15, .032, 4), (.14, .13, .036, 4), (.25, .055, .022, 3), (.27, .02, .012, 3)]), "accent")

    # --- chest: one big calm wedge, broad on top, leaning into the march
    p = P["chest"]
    body = smooth([
        (0.00, .17, .15, 2.6, 0, .00), (.05, .27, .22, 3.0, 0, .01), (.20, .38, .30, 3.6, 0, .02), (.38, .455, .355, 4.0, 0, .02),
        (.53, .475, .365, 4.0, 0, 0), (.585, .465, .355, 4.0, 0, -.01), (.67, .40, .29, 3.6, 0, -.04), (.725, .30, .20, 3.2, 0, -.06), (.745, .17, .12, 2.6, 0, -.07), (.75, .02, .02, 2, 0, -.07)], 7)
    body = seam(seam(body, .13), .565)
    p.loft((0, 0, 1.06), Z, X, paint(body, 0, .125, "graphite"), "shell", 72)
    # neck: a dark gap that separates the head from the torso
    p.loft((.20, 0, 1.60), (.22, 0, 1), X, smooth([(0, .20, .17, 2.6), (.10, .17, .145, 2.6), (.17, .13, .12, 2.6), (.24, .12, .11, 2.4)]), "graphite")
    # power pack, with two exhausts capped by the vents
    p.loft((-.26, 0, 1.40), (-1, 0, .05), Z, smooth([(0, .30, .25, 4), (.10, .30, .25, 4), (.17, .27, .22, 4), (.19, .20, .16, 4), (.195, .02, .02, 3)]), "graphite")
    for s in (1, -1):
        p.loft((-.34, s * .17, 1.50), (-.12, 0, 1), X, smooth([(0, .09, .09, 3), (.14, .105, .095, 3), (.19, .105, .095, 3), (.19, .078, .07, 3), (.12, .07, .06, 3), (.12, .005, .005, 3)]), "steel")
        p.loft((-.355, s * .17, 1.635), (-.12, 0, 1), X, [(0, .068, .058, 3), (.012, .066, .056, 3), (.013, .003, .003, 3)], "heat")
    # shoulder sockets
    p.capsule((0, -.36, 1.54), (0, -.60, 1.54), .125, "graphite")
    p.capsule((0, .36, 1.52), (0, .55, 1.52), .095, "graphite")

    for s, j in ((1, "vent_l"), (-1, "vent_r")):
        P[j].loft((-.475, s * .17, 1.705), (1, 0, .06), Z, smooth([(0, .075, .012, 4), (.02, .112, .024, 4), (.17, .112, .026, 4), (.215, .085, .014, 4)]), "accent")

    # --- head: helmet shell around a dark faceplate with one wide lit slit.
    # White, then black, then light: the front stays obvious at any size.
    p = P["head"]
    O = (.06, 0, 1.86)
    helm = smooth([(-.24, .02, .02, 2.4, 0, .02), (-.235, .10, .08, 2.6, 0, .02), (-.17, .200, .140, 3.0, 0, .03), (.0, .245, .172, 3.4, 0, .045),
                   (.15, .245, .170, 3.6, 0, .045), (.235, .232, .158, 3.6, 0, .045), (.25, .222, .148, 3.6, 0, .045)], 6)
    p.loft(O, X, Z, helm + [(.25, .205, .130, 3.6, 0, .040, "graphite"), (.22, .20, .126, 3.6, 0, .040, "graphite"), (.22, .01, .01, 3, 0, .04, "graphite")], "shell", 64)
    p.loft(O, X, Z, smooth([(.20, .198, .124, 3.6, 0, .040), (.255, .194, .120, 3.6, 0, .038), (.295, .165, .098, 3.4, 0, .034), (.315, .10, .055, 3, 0, .030), (.318, .01, .01, 3, 0, .03)]), "graphite", 64)
    p.loft(O, X, Z, smooth([(.20, .200, .036, 4, 0, .062), (.262, .197, .036, 4, 0, .062), (.305, .162, .033, 4, 0, .062), (.325, .10, .026, 3.4, 0, .062), (.327, .01, .005, 3, 0, .062)]), "eye", 64)
    # crest: a single accent stripe pointing the way it faces
    p.loft(O, X, Z, smooth([(-.16, .020, .012, 3, 0, .172), (-.08, .050, .022, 3.4, 0, .205), (.10, .062, .024, 3.4, 0, .213), (.235, .070, .022, 3.4, 0, .200), (.268, .062, .012, 3.2, 0, .190)]), "accent")
    for s in (1, -1):
        p.disc((.02, s * .238, 1.885), (0, s, 0), .085, .024, "shell", .012)

    # --- aerial: a sprung blade, first thing to move and last to stop
    p = P["aerial"]
    p.capsule((-.30, .26, 1.66), (-.30, .26, 1.75), .028, "graphite")
    p.loft((-.30, .26, 1.74), (-.32, 0, 1), X, smooth([(0, .010, .026, 2.5), (.10, .009, .036, 2.5), (.34, .008, .028, 2.5), (.46, .006, .012, 2.5), (.47, .002, .003, 2.5)]), "shell")
    p.loft((-.30, .26, 1.74), (-.32, 0, 1), X, smooth([(.33, .013, .036, 2.5), (.37, .014, .036, 2.5), (.44, .012, .022, 2.5), (.475, .004, .006, 2.5)]), "accent")

    # --- right arm: the one strong idea, a pile driver as big as the torso
    p = P["pauldron_r"]
    dome = smooth([(-.17, .19, .20, 2.6), (-.08, .245, .262, 2.6), (.05, .245, .262, 2.6), (.14, .20, .215, 2.5), (.19, .12, .13, 2.3), (.205, .02, .02, 2)], 7)
    p.loft((0, -.63, 1.60), (0, -.62, 1), X, seam(dome, -.075), "accent", 64)
    p = P["upper_arm_r"]
    p.capsule((0, -.64, 1.54), (0, -.70, 1.20), .105, "graphite", .095)
    p = P["forearm_r"]
    p.disc((0, -.70, 1.16), Y, .150, .165, "graphite", .03)
    p.disc((0, -.845, 1.16), (0, -1, 0), .125, .035, "steel", .02, "accent")
    drum = smooth([(-.40, .10, .10, 2.6), (-.38, .165, .165, 2.6), (-.30, .212, .216, 2.7), (-.05, .240, .246, 2.8), (.22, .248, .254, 2.8), (.36, .240, .246, 2.8), (.42, .222, .228, 2.7)], 7)
    drum = seam(seam(drum, -.24), .20)
    lip = [(.425, .205, .210, 2.6, 0, 0, "graphite"), (.425, .150, .150, 2.2, 0, 0, "graphite"), (.30, .148, .148, 2.2, 0, 0, "graphite"), (.30, .01, .01, 2, 0, 0, "graphite")]
    p.loft((0, -.72, 1.13), X, Z, drum + lip, "shell", 72)
    # heat ring: brightens as the ram loads
    p.loft((0, -.72, 1.13), X, Z, [(.262, .236, .242, 2.8), (.264, .2545, .2605, 2.8), (.300, .2535, .2595, 2.8), (.302, .236, .242, 2.8)], "heat", 72)
    # breech cap
    p.loft((0, -.72, 1.13), (-1, 0, 0), Z, smooth([(.36, .135, .135), (.40, .125, .125), (.45, .10, .10), (.47, .06, .06), (.472, .005, .005)]), "accent")
    p = P["ram_r"]
    # piston rods stay hidden in the drum until the ram fires
    for dy, dz in ((.075, .055), (-.075, .055), (0, -.085)):
        p.capsule((-.16, -.72 + dy, 1.13 + dz), (.52, -.72 + dy, 1.13 + dz), .034, "steel", n=20)
    hd = smooth([(.445, .16, .165, 2.8), (.47, .235, .242, 3.2), (.52, .272, .280, 3.4), (.62, .272, .280, 3.4), (.66, .255, .262, 3.3), (.66, .255, .262, 3.3), (.675, .23, .236, 3.2)], 6)
    p.loft((0, -.72, 1.13), X, Z, seam(hd, .60) + [(.677, .17, .175, 3, 0, 0, "graphite"), (.655, .155, .16, 3, 0, 0, "graphite"), (.655, .01, .01, 2, 0, 0, "graphite")], "graphite", 72)
    p.loft((0, -.72, 1.13), X, Z, smooth([(.63, .11, .115, 3), (.70, .108, .113, 3), (.725, .085, .09, 3), (.73, .01, .01, 2.5)]), "steel", 48)

    # --- left arm: light, with a guard plate, so the two sides never read alike
    p = P["upper_arm_l"]
    p.capsule((0, .57, 1.52), (0, .62, 1.18), .082, "graphite", .072)
    p.loft((0, .60, 1.50), (0, .55, 1), X, smooth([(-.13, .13, .14, 2.6), (-.05, .155, .165, 2.6), (.05, .15, .16, 2.6), (.11, .10, .11, 2.4), (.13, .02, .02, 2)]), "shell")
    p = P["forearm_l"]
    p.disc((0, .62, 1.18), Y, .085, .085, "graphite", .02)
    p.capsule((0, .62, 1.18), (.36, .62, 1.18), .068, "graphite", .058)
    p.loft((-.06, .695, 1.18), X, Z, smooth([(-.10, .012, .06, 4), (-.06, .032, .13, 4), (.16, .040, .185, 4), (.40, .036, .150, 4), (.50, .022, .07, 4), (.515, .006, .02, 3)]), "shell")
    for dz in (.045, -.045):
        p.capsule((.38, .60, 1.18 + dz), (.50, .60, 1.18 + dz * .7), .036, "steel", .028)

    # --- legs: short and wide, with boots big enough to read from above
    for s, k in ((1, "l"), (-1, "r")):
        y = s * .25
        p = P["thigh_" + k]
        p.loft((0, y, .90), (0, 0, -1), X, smooth([(-.02, .08, .08, 2.6), (.04, .125, .135, 2.8), (.16, .125, .140, 2.8), (.28, .095, .105, 2.6), (.33, .07, .07, 2.4)]), "shell")
        p = P["shin_" + k]
        p.disc((0, y, .48), Y, .092, .108, "graphite", .02)
        p.loft((.015, y, .53), (0, 0, -1), X, smooth([(-.05, .05, .045, 2.8, 0, .07), (.0, .098, .088, 2.8, 0, .05), (.10, .120, .118, 2.9, 0, .015), (.24, .130, .132, 3, 0, 0), (.33, .118, .122, 3, 0, 0), (.36, .09, .09, 3)]), "shell")
        p.disc((.137, y, .50), (1, 0, .15), .055, .016, "accent", .01)
        p = P["foot_" + k]
        p.loft((0, y, .10), Z, X, smooth([(0, .085, .085, 3), (.06, .088, .088, 3), (.11, .07, .07, 3)]), "graphite")
        boot = smooth([(-.17, .085, .045, 3.4, 0, -.005), (-.13, .130, .070, 3.4, 0, .018), (.02, .145, .080, 3.4, 0, .028), (.16, .158, .062, 3.4, 0, .010), (.26, .145, .045, 3.4, 0, -.007), (.30, .10, .028, 3.2, 0, -.022)], 6)
        p.loft((0, y, .067), X, Z, seam(boot, .13), "shell")
        p.loft((0, y, .020), X, Z, smooth([(-.18, .10, .018, 4), (-.15, .145, .020, 4), (.24, .162, .020, 4), (.315, .11, .018, 4)]), "graphite")
    return P


def armature():
    arm = bpy.data.armatures.new("robot_rig")
    ob = bpy.data.objects.new("robot_rig", arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for j, (parent, pos) in motion.JOINTS.items():
        b = arm.edit_bones.new(j)
        b.head = pos
        b.tail = Vector(pos) + Vector((0, 0.15, 0))  # rest axes = world axes
        b.roll = 0
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in ob.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return ob


class Robot:
    """One robot on stage. Pass another robot as `like` to share its meshes."""

    def __init__(self, like=None, live_glow=True):
        self.rig = armature()
        self.meshes = {}
        mats = None if like else materials(live_glow)
        built = like.meshes if like else parts()
        for j, src in built.items():
            if like:
                ob = src.copy()
                bpy.context.scene.collection.objects.link(ob)
            else:
                ob = src.build("robot_" + j, mats, motion.JOINTS[j][1])
            ob.parent = self.rig
            ob.parent_type = "BONE"
            ob.parent_bone = j
            # Bone parenting hangs children from the tail; step back to the head.
            ob.matrix_parent_inverse = Matrix.Translation((0, -0.15, 0))
            self.meshes[j] = ob

    def pose(self, channels, x=0.0, y=0.0):
        self.rig.location = (x, y, 0)
        for j, (R, off) in motion.solve(channels, channels).items():
            pb = self.rig.pose.bones[j]
            pb.rotation_quaternion = Matrix(R.tolist()).to_quaternion()
            pb.location = off
        self.meshes["head"].color[3] = max(0, channels["glow"])
        for j in ("chest", "forearm_r"):
            self.meshes[j].color[3] = max(0, channels["heat"])


class Target:
    """A plain sprung practice pad, so a blow has something to land on."""

    SPOT = 0.17  # pad face, ahead of its centre

    def __init__(self, x, y, mats=None, scale=1.0):
        if mats is None:
            mats = materials()
        base, pad = Part(), Part()
        base.loft((0, 0, 0), (0, 0, 1), (1, 0, 0), smooth([(0, .36, .36, 3), (.02, .38, .38, 3), (.09, .36, .36, 3), (.13, .20, .20, 2.6), (.16, .10, .10, 2.4), (.17, .01, .01, 2)]), "graphite")
        pad.capsule((0, 0, .10), (0, 0, .95), .075, "steel")
        pad.loft((.13, 0, 1.12), (-1, 0, 0), (0, 0, 1), smooth([(-.17, .30, .30, 3.4), (-.15, .36, .36, 3.4), (-.02, .38, .38, 3.4), (.10, .36, .36, 3.4), (.13, .28, .28, 3.4), (.135, .02, .02, 3)]), "graphite")
        pad.loft((-.02, 0, 1.12), (-1, 0, 0), (0, 0, 1), smooth([(-.04, .24, .24, 3.4), (.015, .24, .24, 3.4), (.03, .21, .21, 3.4), (.032, .01, .01, 3)]), "shell")
        self.pad = pad.build("target_pad", mats, (0, 0, .10))
        foot = base.build("target_base", mats, (0, 0, 0))
        foot.location = (x, y, 0)
        self.pad.location = (x, y, .10 * scale)
        foot.scale = self.pad.scale = (scale,) * 3

    def hit(self, since):
        """since: seconds since the last blow, or None."""
        a = 0.0
        if since is not None and since >= 0:
            # Slammed back in two frames, held while the ram pushes, then rings.
            ring = max(0, since - 0.10)
            a = 0.46 * min(1, since / 0.045) * math.exp(-4.2 * ring) * math.cos(13 * ring)
        self.pad.rotation_euler[1] = a
