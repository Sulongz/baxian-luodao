"""
从零生成卡通风（大头小身子）的仙人模型：纯色分部件建模 + 骨架 + 动作，导出游戏用 glb。

用法（在项目根目录 baxian-luodao 下运行）：
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
    -P tools/blender/build_chibi.py -- <角色id> <输出.glb>

设计要点（详见 art/chibi/README.md）：
  - 约 2.5 头身，T 字站姿建模，面朝 -Y（导出后朝 +Z，符合游戏约定）。
  - 不用贴图，全部纯色材质：干净、文件小、和卡通风小岛一致。
  - 骨架借用吕洞宾那套（66 根骨头 + 动作），按卡通比例重新摆位，动作名不变，游戏代码不用改。
  - 权重手工指定：头、剑、靴子等硬的部件只跟一根骨头（不会被扯坏）；袍子按高度在骨盆和双腿之间平滑过渡。
"""
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix, Euler, Quaternion

ROOT = os.getcwd()
# 原始写实骨架 + 动作（Mesh2Motion 版吕洞宾）。固定来源，千万别改成游戏里的成品 glb，否则骨架会被重复缩放。
LV_GLB = os.path.join(ROOT, "art/skeleton-src/lvdongbin-mesh2motion.glb")
args = sys.argv[sys.argv.index("--") + 1:]
CHAR_ID, OUT = args[0], args[1]


def log(*a):
    print("[chibi]", *a, flush=True)


# ============ 角色配置 ============
CHARS = {
    "lvdongbin": dict(
        skin=0xF7D7BF, robe=0xF5F1E8, trim=0x3D6F9E, trim_dark=0x274B70, sash=0x1F3550,
        gold=0xE0B860, hair=0x1E1F27, boot=0x26262C, sole=0x4A3426, pants=0x3B414E,
        eye=0x2B2233, blush=0xF4A6A0, mouth=0xB4505A,
        scabbard=0x23344D, grip=0x5A3A28, tassel=0xD8463C,
        hat="crown", props=["sword"],
    ),
    "tieguaili": dict(
        skin=0xECC3A0, robe=0x6A6848, trim=0xB89048, trim_dark=0x47452F, sash=0x3E2B1E,
        gold=0xE0B860, hair=0x2B2520, boot=0x2D2620, sole=0x4A3426, pants=0x464234,
        eye=0x2A201E, blush=0xE89B8C, mouth=0xA44A48,
        gourd=0xD89B38, iron=0x4A4C54, tassel=0xD8463C,
        hat="band", beard="short", props=["gourd", "crutch"],
    ),
    "hanzhongli": dict(
        skin=0xF3CAAB, robe=0xC44B34, trim=0xF2E2C6, trim_dark=0x7E2B1E, sash=0x6E261C,
        gold=0xE6BD5C, hair=0x1E1D22, boot=0x2A2322, sole=0x4A3426, pants=0x52342C,
        eye=0x2B2228, blush=0xF09B92, mouth=0xB0484C,
        fan=0x58B468, grip=0x6B4428, tassel=0xE6BD5C,
        hat="twin", beard="long", props=["fan"],
    ),
    "zhangguolao": dict(
        skin=0xEFC8AA, robe=0x828894, trim=0xEFEBE0, trim_dark=0x505664, sash=0x3E4352,
        gold=0xD8B45E, hair=0xEAE8E2, boot=0x2C2D33, sole=0x4A3426, pants=0x4B4F5A,
        eye=0x2D2A33, blush=0xEBA49C, mouth=0xA85258,
        drum=0x9A7242, tassel=0xD8463C,
        hat="cap", beard="white", props=["drum"],
    ),
    "hexiangu": dict(
        skin=0xFAE0CE, robe=0xE89BB0, trim=0xFCF3F2, trim_dark=0xB45C78, sash=0xA44564,
        gold=0xECC76C, hair=0x1C1722, boot=0x7A384E, sole=0xF2EAE4, pants=0xE8C8D2,
        eye=0x302036, blush=0xF6A2AE, mouth=0xC85468,
        lotus=0xF69CB8, stem=0x4F9446, tassel=0xF6C468,
        hat="lotus", female=True, props=["lotus"],
    ),
    "lancaihe": dict(
        skin=0xF8D9C2, robe=0x4C94CC, trim=0xEEF5F2, trim_dark=0x295D86, sash=0x26567C,
        gold=0xE8C262, hair=0x201C1E, boot=0x283644, sole=0x4A3426, pants=0x3B566E,
        eye=0x222A3A, blush=0xF4A6A4, mouth=0xB8525E,
        basket=0xCFA258, flower1=0xF68CA8, flower2=0xFFE066, flower3=0x78E4B0,
        hat="bandYoung", props=["basket"],
    ),
    "hanxiangzi": dict(
        skin=0xF7D8C0, robe=0x3E8E6E, trim=0xF3F1E5, trim_dark=0x225642, sash=0x1E4A3A,
        gold=0xE0B860, hair=0x181920, boot=0x22302A, sole=0x4A3426, pants=0x324C42,
        eye=0x222E2C, blush=0xF2A6A0, mouth=0xB2505A,
        jade=0x6CE4B4, tassel=0xD8463C,
        hat="jadebun", props=["flute"],
    ),
    "caoguojiu": dict(
        skin=0xF4CCAE, robe=0x9C2C32, trim=0xF4E7CF, trim_dark=0x5C181C, sash=0x3C181C,
        gold=0xECC460, hair=0x191920, boot=0x222024, sole=0xEAE4D8, pants=0x4A2628,
        eye=0x2A2228, blush=0xF0A098, mouth=0xAE4C52,
        jade=0x7AE8B8, tassel=0xECC460,
        hat="official", beard="short", props=["tablet", "badge"],
    ),
}
C = CHARS[CHAR_ID]

# ============ 卡通比例（总高约 1，脚底 z=0）============
HEAD_C = Vector((0, 0.0, 0.725)); HEAD_R = Vector((0.175, 0.162, 0.168))
ARM_Z = 0.53
SHOULDER_X, ELBOW_X, WRIST_X, TIP_X = 0.10, 0.20, 0.29, 0.335
HIP_Z, KNEE_Z, ANKLE_Z = 0.30, 0.17, 0.055
LEG_X = 0.055

# lv 骨架关键高度 -> 卡通高度（分段线性映射），手臂横向同理
Z_MAP = [(0, 0), (0.048, ANKLE_Z), (0.258, KNEE_Z), (0.449, HIP_Z), (0.708, ARM_Z), (0.769, 0.58), (0.837, 0.90)]
X_ARM_MAP = [(0, 0), (0.085, SHOULDER_X), (0.23, ELBOW_X), (0.367, WRIST_X), (0.50, TIP_X + 0.03)]


def pw(table, v):
    for (a0, b0), (a1, b1) in zip(table, table[1:]):
        if v <= a1:
            return b0 + (b1 - b0) * (v - a0) / (a1 - a0)
    (a0, b0), (a1, b1) = table[-2], table[-1]
    return b0 + (b1 - b0) * (v - a0) / (a1 - a0)


# ============ 工具函数 ============
def srgb2lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


MATS = {}


def mat(key, rough=0.75):
    if key in MATS:
        return MATS[key]
    hexv = C[key] if isinstance(key, str) and key in C else key
    m = bpy.data.materials.new(f"M_{key}")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    r, g, b = [srgb2lin(((hexv >> s) & 255) / 255) for s in (16, 8, 0)]
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    MATS[key] = m
    return m


PARTS = []  # (obj, weight_fn)


def finish(obj, material, weights, subdiv=0, smooth=True):
    obj.data.materials.append(material) if material else None
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if subdiv:
        m = obj.modifiers.new("sub", "SUBSURF"); m.levels = subdiv; m.render_levels = subdiv
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=m.name)
    PARTS.append((obj, weights))
    return obj


def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return o


def loft(name, rings, axis="z", segs=24, cap0=True, cap1=True, cap_mat=None, inner_rings=0):
    """rings: (t, c1, c2, r1, r2)。axis=z: 中心(c1=x,c2=y)，半径(r1=x,r2=y)；axis=x: 中心(c1=y,c2=z)，半径(r1=y,r2=z)。"""
    bm = bmesh.new(); loops = []
    for (t, c1, c2, r1, r2) in rings:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            u, v = c1 + r1 * math.cos(a), c2 + r2 * math.sin(a)
            co = (u, v, t) if axis == "z" else (t, u, v)
            ring.append(bm.verts.new(co))
        loops.append(ring)
    caps = []  # 用第二种材质的面（封口 + 末尾 inner_rings 段，比如袖口里面）
    nseg = len(loops) - 1
    for k_, (r0, r1_) in enumerate(zip(loops, loops[1:])):
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((r0[i], r0[j], r1_[j], r1_[i]))
            if k_ >= nseg - inner_rings:
                caps.append(f)
    for k, ring, flip in ((cap0, loops[0], True), (cap1, loops[-1], False)):
        if not k:
            continue
        c = bm.verts.new(sum((v.co for v in ring), Vector()) / len(ring))
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((c, ring[j], ring[i]) if flip else (c, ring[i], ring[j]))
            caps.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if cap_mat is not None:
        for f in caps:
            f.material_index = 1
    o = new_obj(name, bm)
    return o


def ellipsoid(name, center, radii, rot=(0, 0, 0), segs=32, rings=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    M = Matrix.Translation(center) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*radii, 1))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return new_obj(name, bm)


def cylinder(name, p0, p1, r0, r1=None, segs=20):
    r1 = r0 if r1 is None else r1
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r0, radius2=r1, depth=d.length)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    M = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return new_obj(name, bm)


def box(name, center, size, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    M = Matrix.Translation(center) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    o = new_obj(name, bm)
    bev = o.modifiers.new("bev", "BEVEL"); bev.width = min(size) * 0.3; bev.segments = 2
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=bev.name)
    return o


def tube(name, pts, radius, segs=10):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (*co, 1)
    sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    cu.bevel_depth = radius; cu.bevel_resolution = 3; cu.resolution_u = segs; cu.use_fill_caps = True
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def patch(name, fn, nu=12, nv=12, thick=0.003):
    """参数曲面片：fn(u in[0,1], v in[0,1]) -> 坐标。加厚防止背面穿透。"""
    bm = bmesh.new(); grid = []
    for j in range(nv + 1):
        row = [bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)]
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    o = new_obj(name, bm)
    if thick:
        s = o.modifiers.new("sol", "SOLIDIFY"); s.thickness = thick; s.offset = 0
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=s.name)
    return o


# ---- 表面函数（贴合用）----
def interp_rings(rings, z):
    rs = sorted(rings)
    if z <= rs[0][0]:
        return rs[0]
    for a, b in zip(rs, rs[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(a[k] + (b[k] - a[k]) * t for k in range(5))
    return rs[-1]


def front_y(rings, x, z, off=0.0):
    _, cx, cy, rx, ry = interp_rings(rings, z)
    k = max(0.0, 1 - ((x - cx) / (rx + off)) ** 2)
    return cy - (ry + off) * math.sqrt(k)


def head_front_y(x, z, off=0.0):
    k = 1 - (x / (HEAD_R.x + off)) ** 2 - ((z - HEAD_C.z) / (HEAD_R.z + off)) ** 2
    return HEAD_C.y - (HEAD_R.y + off) * math.sqrt(max(0.0, k))


# ---- 权重函数：输入顶点世界坐标，返回 {骨头: 权重} ----
def rigid(bone):
    return lambda p: {bone: 1.0}


def smooth01(t):
    t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)


def w_torso(p):
    z = p.z
    a = smooth01((z - 0.36) / 0.08); b = smooth01((z - 0.46) / 0.08)
    return {"spine_01": 1 - a, "spine_02": a * (1 - b), "spine_03": b}


def w_skirt(p):
    # 0 腰 -> 1 下摆；前片比后片更早跟大腿走，抬膝时膝盖不会顶穿袍子
    span = 0.29 - 0.12 * smooth01(-p.y / 0.08)
    t = smooth01((0.37 - p.z) / span)
    side_l = smooth01((p.x + 0.045) / 0.09)  # x<0 右腿，x>0 左腿
    legs = 0.8 * t
    calf = 0.35 * smooth01((0.17 - p.z) / 0.1)
    w = {"pelvis": 1 - legs}
    for s, share in (("l", side_l), ("r", 1 - side_l)):
        w[f"thigh_{s}"] = legs * share * (1 - calf)
        w[f"calf_{s}"] = legs * share * calf
    return w


def w_sleeve(side):
    def f(p):
        a = smooth01((abs(p.x) - (ELBOW_X - 0.04)) / 0.08)
        return {f"upperarm_{side}": 1 - a, f"lowerarm_{side}": a}
    return f


def w_leg(side):
    def f(p):
        a = smooth01((KNEE_Z + 0.03 - p.z) / 0.06)
        return {f"thigh_{side}": 1 - a, f"calf_{side}": a}
    return f


# ============ 建模 ============
def build_head():
    o = ellipsoid("Head", HEAD_C, HEAD_R, segs=40, rings=20); finish(o, mat("skin"), rigid("head"))
    # 眼睛（竖椭圆，位置偏下、间距宽 = 可爱）
    for s in (1, -1):
        x, z = 0.068 * s, 0.692
        y = head_front_y(x, z)
        e = ellipsoid(f"Eye{s}", (x, y + 0.004, z), (0.025, 0.012, 0.033), segs=20, rings=10)
        finish(e, mat("eye", 0.3), rigid("head"))
        hl = ellipsoid(f"EyeHi{s}", (x - 0.008, head_front_y(x - 0.008, z + 0.012) - 0.006, z + 0.012), (0.0085, 0.005, 0.0085), segs=12, rings=6)
        finish(hl, mat(0xFFFFFF, 0.2), rigid("head"))
        hl2 = ellipsoid(f"EyeHi2{s}", (x + 0.008, head_front_y(x + 0.008, z - 0.013) - 0.005, z - 0.013), (0.0045, 0.004, 0.0045), segs=10, rings=5)
        finish(hl2, mat(0xFFFFFF, 0.2), rigid("head"))
        # 剑眉：外端上挑
        bx, bz = 0.07 * s, 0.748
        b = ellipsoid(f"Brow{s}", (bx, head_front_y(bx, bz) + 0.002, bz), (0.027, 0.007, 0.0062), rot=(0, -0.28 * s, 0), segs=12, rings=6)
        finish(b, mat("hair"), rigid("head"))
        # 腮红
        cx_, cz = 0.108 * s, 0.655
        bl = ellipsoid(f"Blush{s}", (cx_, head_front_y(cx_, cz) + 0.003, cz), (0.024, 0.006, 0.013), segs=14, rings=6)
        bl.rotation_euler = (0, 0, 0)
        finish(bl, mat("blush", 0.9), rigid("head"))
    # 嘴：小微笑
    m = tube("Mouth", [(-0.016, head_front_y(-0.016, 0.640) - 0.001, 0.640), (0, head_front_y(0, 0.631) - 0.002, 0.631), (0.016, head_front_y(0.016, 0.640) - 0.001, 0.640)], 0.0035, segs=6)
    finish(m, mat("mouth", 0.6), rigid("head"))
    # 胡须（可爱卡通风）
    bd = C.get("beard")
    if bd:
        bcol = "hair"
        # 小八字胡
        for s in (1, -1):
            mu = ellipsoid(f"Must{s}", (0.024 * s, head_front_y(0.024 * s, 0.646) - 0.004, 0.646), (0.022, 0.008, 0.009), rot=(0, 0.25 * s, 0), segs=12, rings=6)
            finish(mu, mat(bcol, 0.6), rigid("head"))
        if bd in ("long", "white"):
            bh = 0.095 if bd == "long" else 0.085
            br = loft("Beard", [(0.618, 0, head_front_y(0, 0.618) - 0.006, 0.044, 0.020),
                                (0.618 - bh * 0.55, 0, head_front_y(0, 0.618) - 0.016, 0.036, 0.018),
                                (0.618 - bh, 0, head_front_y(0, 0.618) - 0.020, 0.012, 0.008)], segs=16)
            finish(br, mat(bcol, 0.6), rigid("head"), subdiv=1)
        else:
            br = ellipsoid("BeardShort", (0, head_front_y(0, 0.608) - 0.004, 0.608), (0.030, 0.016, 0.026), segs=14, rings=8)
            finish(br, mat(bcol, 0.6), rigid("head"))
    # 不做耳朵：卡通大头配耳朵像贴了块皮，鬓发和后发把两侧盖住更干净


def hairline(x):
    """额前发际线高度：中缝最高（中分），两侧弯下到眉毛上方，再沿太阳穴往下走到鬓角。"""
    ax = abs(x)
    if ax < 0.075:
        return 0.812 - 0.044 * (ax / 0.075) ** 0.75
    return 0.768 - 0.55 * (ax - 0.075) ** 1.15


def build_hair():
    # 头发壳比头大一圈。删掉脸前发际线以下的面，再把切口上的顶点吸附到发际线曲线上
    # （切口就是光滑曲线，没有锯齿），最后加厚，让刘海有一道干净利落的厚边。
    hc = HEAD_C + Vector((0, 0.008, 0.006)); hr = HEAD_R + Vector((0.012, 0.013, 0.014))
    o = ellipsoid("HairShell", hc, hr, segs=72, rings=36)
    bm = bmesh.new(); bm.from_mesh(o.data)
    kill = [f for f in bm.faces if (lambda c: c.y < 0.03 and c.z < hairline(c.x))(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    for v in bm.verts:
        if v.is_boundary and abs(v.co.x) < 0.165 and v.co.y < 0:
            x = v.co.x; z = hairline(x)
            k = 1 - (x / hr.x) ** 2 - ((z - hc.z) / hr.z) ** 2
            if k > 0:
                v.co = Vector((x, hc.y - hr.y * math.sqrt(k), z))
    bm.to_mesh(o.data); bm.free()
    sol = o.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.012; sol.offset = -1; sol.use_rim = True
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=sol.name)
    finish(o, mat("hair", 0.55), rigid("head"))
    for s in (1, -1):
        # 鬓发：贴着脸侧的扁平发束，末端收尖
        rings = []
        for i, z in enumerate((0.75, 0.715, 0.68, 0.645, 0.615, 0.595)):
            t = i / 5
            rx = 0.026 * (1 - 0.8 * t ** 1.6); ry = 0.038 * (1 - 0.55 * t ** 1.3)
            x = s * (0.168 - 0.03 * t ** 1.4)  # 下端往脸颊收
            rings.append((z, x, -0.055 - 0.035 * t, rx, ry))
        lock = loft(f"Lock{s}", rings, segs=16)
        finish(lock, mat("hair", 0.55), rigid("head"), subdiv=1)
    # 后面披发：从后脑垂到背心，末端圆收（何仙姑稍长）
    h_long = C.get("female")
    rings = [(0.74, 0, 0.11, 0.14, 0.07), (0.66, 0, 0.13, 0.13, 0.06), (0.58, 0, 0.13, 0.115, 0.045),
             (0.51, 0, 0.12, 0.095, 0.03), (0.43 if h_long else 0.475, 0, 0.115, 0.065 if h_long else 0.06, 0.018)]
    back = loft("HairBack", rings, segs=24)
    finish(back, mat("hair", 0.55), lambda p: {"head": smooth01((p.z - 0.55) / 0.1), "spine_03": 1 - smooth01((p.z - 0.55) / 0.1)}, subdiv=1)
    # 角色专属头饰/发髻
    hat = C.get("hat", "crown")
    if hat in ("crown", "jadebun"):
        bun = ellipsoid("Bun", (0, 0.01, 0.925), (0.058, 0.055, 0.052), segs=24, rings=12)
        finish(bun, mat("hair", 0.55), rigid("head"))
        crown = loft("Crown", [(0.885, 0, 0.01, 0.05, 0.048), (0.915, 0, 0.01, 0.055, 0.053), (0.925, 0, 0.01, 0.05, 0.048)], segs=24, cap0=True, cap1=False)
        finish(crown, mat("jade" if hat == "jadebun" else "gold", 0.35), rigid("head"))
        pin = cylinder("Pin", (-0.1, 0.01, 0.93), (0.1, 0.01, 0.93), 0.006, segs=10)
        finish(pin, mat("jade" if hat == "jadebun" else "gold", 0.35), rigid("head"))
        for s in (1, -1):
            knob = ellipsoid(f"PinKnob{s}", (0.1 * s, 0.01, 0.93), (0.013, 0.013, 0.013), segs=12, rings=6)
            finish(knob, mat("gold", 0.35), rigid("head"))
    elif hat == "band":
        # 铁拐李：额前金箍
        band = loft("HeadBand", [(0.81, 0, 0.008, 0.184, 0.172), (0.835, 0, 0.008, 0.184, 0.172)], segs=32, cap0=False, cap1=False)
        finish(band, mat("gold", 0.35), rigid("head"))
        gem = ellipsoid("BandGem", (0, -0.168, 0.822), (0.018, 0.010, 0.018), segs=12, rings=6)
        finish(gem, mat("tassel", 0.4), rigid("head"))
    elif hat == "twin":
        # 汉钟离：可爱双发髻 + 金发圈
        for s in (1, -1):
            b = ellipsoid(f"TwinBun{s}", (0.095 * s, 0.01, 0.905), (0.055, 0.052, 0.052), segs=20, rings=10)
            finish(b, mat("hair", 0.55), rigid("head"))
            rg = loft(f"TwinRing{s}", [(0.865, 0.092 * s, 0.01, 0.046, 0.044), (0.885, 0.092 * s, 0.01, 0.048, 0.046)], segs=20, cap0=False, cap1=False)
            finish(rg, mat("gold", 0.35), rigid("head"))
    elif hat == "cap":
        # 张果老：圆顶软道帽
        cap = loft("SoftCap", [(0.815, 0, 0.008, 0.184, 0.172), (0.875, 0, 0.008, 0.174, 0.162),
                               (0.94, 0, 0.008, 0.125, 0.118), (0.975, 0, 0.008, 0.05, 0.048)], segs=28, cap0=False, cap1=True)
        finish(cap, mat("sash", 0.7), rigid("head"), subdiv=1)
        brim = loft("CapBrim", [(0.805, 0, 0.008, 0.190, 0.178), (0.835, 0, 0.008, 0.190, 0.178)], segs=28, cap0=False, cap1=False)
        finish(brim, mat("gold", 0.35), rigid("head"))
    elif hat == "lotus":
        # 何仙姑：优雅高髻 + 粉莲花头饰
        bun = ellipsoid("HighBun", (0, 0.01, 0.935), (0.062, 0.058, 0.064), segs=24, rings=12)
        finish(bun, mat("hair", 0.55), rigid("head"))
        pin = cylinder("LotusPin", (-0.105, 0.01, 0.935), (0.105, 0.01, 0.935), 0.0055, segs=10)
        finish(pin, mat("gold", 0.35), rigid("head"))
        for k in range(6):
            a = k * math.pi / 3
            p = ellipsoid(f"HeadPetal{k}", (0.068 + math.cos(a) * 0.024, -0.025, 0.915 + math.sin(a) * 0.024), (0.022, 0.010, 0.022), segs=12, rings=6)
            finish(p, mat("lotus", 0.45), rigid("head"))
        core = ellipsoid("HeadLotusCore", (0.068, -0.032, 0.915), (0.014, 0.010, 0.014), segs=10, rings=6)
        finish(core, mat("gold", 0.35), rigid("head"))
    elif hat == "bandYoung":
        # 蓝采和：小丸子头 + 蓝金发带
        bun = ellipsoid("YoungBun", (0, 0.04, 0.915), (0.052, 0.050, 0.048), segs=20, rings=10)
        finish(bun, mat("hair", 0.55), rigid("head"))
        band = loft("YoungBand", [(0.805, 0, 0.008, 0.185, 0.173), (0.835, 0, 0.008, 0.185, 0.173)], segs=32, cap0=False, cap1=False)
        finish(band, mat("sash", 0.65), rigid("head"))
        for s in (1, -1):
            rb = box(f"BandTail{s}", (0.042 * s, 0.175, 0.74), (0.024, 0.008, 0.15), rot=(0.18, 0, 0.12 * s))
            finish(rb, mat("sash", 0.65), rigid("head"))
    elif hat == "official":
        # 曹国舅：乌纱官帽 + 两侧长帽翅（Q版背影正面都一眼认出）
        hat_b = loft("OffHat", [(0.82, 0, 0.008, 0.182, 0.170), (0.915, 0, 0.008, 0.155, 0.148),
                                (0.96, 0, 0.022, 0.125, 0.125), (0.99, 0, 0.028, 0.085, 0.085)], segs=28, cap0=False, cap1=True)
        finish(hat_b, mat("hair", 0.5), rigid("head"), subdiv=1)
        band = loft("OffBand", [(0.815, 0, 0.008, 0.186, 0.174), (0.842, 0, 0.008, 0.186, 0.174)], segs=28, cap0=False, cap1=False)
        finish(band, mat("gold", 0.35), rigid("head"))
        badge = box("OffGem", (0, -0.172, 0.865), (0.042, 0.016, 0.042))
        finish(badge, mat("gold", 0.35), rigid("head"))
        for s in (1, -1):
            wing = box(f"HatWing{s}", (0.245 * s, 0.028, 0.905), (0.21, 0.014, 0.046), rot=(0, -0.06 * s, 0))
            finish(wing, mat("hair", 0.5), rigid("head"))


TORSO = [(0.33, 0, 0, 0.112, 0.085), (0.40, 0, 0, 0.108, 0.082), (0.47, 0, 0, 0.112, 0.084),
         (0.52, 0, 0, 0.116, 0.086), (0.55, 0, 0, 0.102, 0.077), (0.572, 0, 0, 0.06, 0.05)]
SKIRT = [(0.375, 0, 0.004, 0.116, 0.09), (0.30, 0, 0.005, 0.126, 0.099), (0.20, 0, 0.008, 0.146, 0.118),
         (0.11, 0, 0.01, 0.165, 0.134), (0.065, 0, 0.01, 0.172, 0.141)]


def build_body():
    finish(loft("Torso", TORSO, segs=28), mat("robe"), w_torso, subdiv=1)
    neck = cylinder("Neck", (0, 0, 0.54), (0, 0, 0.6), 0.045)
    finish(neck, mat("skin"), lambda p: {"neck_01": 1.0})
    sk = loft("Skirt", SKIRT, segs=32, cap0=False, cap1=True)
    finish(sk, mat("robe"), w_skirt, subdiv=1)
    # 下摆蓝镶边
    hem = loft("Hem", [(0.09, 0, 0.01, 0.170, 0.139), (0.06, 0, 0.01, 0.1755, 0.1445), (0.052, 0, 0.01, 0.170, 0.139)], segs=32, cap0=False, cap1=False)
    finish(hem, mat("trim"), w_skirt, subdiv=1)
    # 蓝边上方一圈细金线
    gz = 0.097
    _, cx, cy, rx, ry = interp_rings(SKIRT, gz)
    hg = loft("HemGold", [(gz + 0.004, cx, cy, rx + 0.0025, ry + 0.0025), (gz - 0.004, cx, cy, rx + 0.003, ry + 0.003)], segs=32, cap0=False, cap1=False)
    finish(hg, mat("gold", 0.35), w_skirt, subdiv=1)
    # 交领（右衽：角色左襟压右襟）
    def collar_pts(sx, z_end, x_end):
        pts = [(0.0, 0.07, 0.575), (0.05 * sx, 0.035, 0.574), (0.058 * sx, -0.03, 0.566)]
        for z, x in ((0.535, 0.03 * sx), (0.49, 0.0 + x_end * 0.3), (z_end, x_end)):
            pts.append((x, front_y(TORSO, x, z, 0.008), z))
        return pts
    finish(tube("CollarIn", collar_pts(-1, 0.47, 0.025), 0.011), mat("trim_dark"), w_torso)
    finish(tube("CollarOut", collar_pts(1, 0.40, -0.07), 0.012), mat("trim"), w_torso)
    # 外襟领边内侧细金线
    gp = [(x + 0.012 * (1 if i > 2 else 0), y - 0.004, z) for i, (x, y, z) in enumerate(collar_pts(1, 0.40, -0.07))]
    gp = [(x, front_y(TORSO, x, z, 0.012) if i > 2 else y, z) for i, (x, y, z) in enumerate(gp)]
    finish(tube("CollarGold", gp[2:], 0.0035), mat("gold", 0.35), w_torso)
    # 腰带 + 金扣 + 飘带
    belt = loft("Belt", [(0.40, 0, 0.004, 0.117, 0.091), (0.395, 0, 0.004, 0.121, 0.095), (0.35, 0, 0.004, 0.122, 0.096), (0.345, 0, 0.004, 0.118, 0.092)], segs=32, cap0=False, cap1=False)
    finish(belt, mat("sash"), rigid("pelvis"))
    buckle = cylinder("Buckle", (0, -0.088, 0.372), (0, -0.108, 0.372), 0.024, segs=6)
    buckle.rotation_euler = (0, 0, 0)
    finish(buckle, mat("gold", 0.35), rigid("pelvis"), smooth=False)
    gem = ellipsoid("Gem", (0, -0.109, 0.372), (0.01, 0.005, 0.01), segs=12, rings=6)
    finish(gem, mat("trim"), rigid("pelvis"))
    for s in (1, -1):
        def ribbon(u, v, s=s):
            z = 0.355 - v * 0.15
            x = s * (0.03 + 0.004 * v) + (u - 0.5) * 0.02
            return (x, front_y(SKIRT, x, z, 0.007), z)
        finish(patch(f"Ribbon{s}", ribbon, nu=3, nv=8), mat("sash"), w_skirt)
        tz = 0.2
        tx = s * 0.034
        tas = cylinder(f"RibTassel{s}", (tx, front_y(SKIRT, tx, tz, 0.009), tz), (tx, front_y(SKIRT, tx, tz - 0.04, 0.009), tz - 0.04), 0.006, 0.011, segs=10)
        finish(tas, mat("gold", 0.4), w_skirt)


def build_arms():
    for s, side in ((1, "l"), (-1, "r")):
        rings = [(0.07, 0, ARM_Z, 0.054, 0.054), (0.12, 0, ARM_Z, 0.056, 0.057), (0.17, 0, ARM_Z - 0.006, 0.062, 0.067),
                 (0.215, 0, ARM_Z - 0.016, 0.068, 0.083), (0.252, 0, ARM_Z - 0.03, 0.072, 0.098), (0.268, 0, ARM_Z - 0.035, 0.073, 0.103),
                 (0.262, 0, ARM_Z - 0.03, 0.058, 0.085), (0.235, 0, ARM_Z - 0.02, 0.045, 0.06)]  # 袖口向里凹进去，像真的开口
        if s < 0:
            rings = [(-t, a, b, c, d) for (t, a, b, c, d) in rings]
        sl = loft(f"Sleeve{side}", rings, axis="x", segs=28, cap0=True, cap1=True, cap_mat=True, inner_rings=2)
        sl.data.materials.append(mat("robe")); sl.data.materials.append(mat("trim_dark"))
        finish(sl, None, w_sleeve(side), subdiv=1)
        x0, x1 = 0.252 * s, 0.272 * s
        cuff = loft(f"Cuff{side}", [(x0, 0, ARM_Z - 0.03, 0.0755, 0.1015), (x1, 0, ARM_Z - 0.036, 0.077, 0.1065)], axis="x", segs=28, cap0=False, cap1=False)
        finish(cuff, mat("trim"), rigid(f"lowerarm_{side}"), subdiv=1)
        # 袖口蓝边内侧一圈金线
        gx = 0.249 * s
        gold_ring = loft(f"CuffGold{side}", [(gx - 0.003 * s, 0, ARM_Z - 0.029, 0.0745, 0.1003), (gx + 0.003 * s, 0, ARM_Z - 0.0295, 0.0748, 0.1008)], axis="x", segs=28, cap0=False, cap1=False)
        finish(gold_ring, mat("gold", 0.35), rigid(f"lowerarm_{side}"), subdiv=1)
        hand = ellipsoid(f"Hand{side}", (0.295 * s, -0.004, ARM_Z), (0.036, 0.03, 0.033), segs=20, rings=10)
        finish(hand, mat("skin"), rigid(f"hand_{side}"))
        thumb = ellipsoid(f"Thumb{side}", (0.285 * s, -0.03, ARM_Z + 0.006), (0.013, 0.013, 0.012), segs=12, rings=6)
        finish(thumb, mat("skin"), rigid(f"hand_{side}"))


def build_legs():
    for s, side in ((1, "l"), (-1, "r")):
        x = LEG_X * s
        # 只做膝盖以下的小腿（大腿完全藏在袍子里，做了反而会在抬腿时顶出来）
        leg = loft(f"Leg{side}", [(0.19, x, 0, 0.036, 0.036), (0.09, x, 0, 0.034, 0.034)], segs=16)
        finish(leg, mat("pants"), w_leg(side))
        boot = loft(f"Boot{side}", [(0.0, x, -0.022, 0.041, 0.064), (0.012, x, -0.022, 0.044, 0.067), (0.035, x, -0.015, 0.043, 0.06),
                                    (0.065, x, -0.002, 0.04, 0.046), (0.12, x, 0, 0.041, 0.043), (0.125, x, 0, 0.044, 0.046)], segs=24)
        finish(boot, mat("boot", 0.6), rigid(f"foot_{side}"), subdiv=1)
        sole = loft(f"Sole{side}", [(0.0, x, -0.022, 0.043, 0.066), (0.008, x, -0.022, 0.044, 0.067)], segs=24)
        finish(sole, mat("sole", 0.8), rigid(f"foot_{side}"))


def build_sword():
    """剑在局部坐标里竖着建（柄朝上），再斜挂到背上：柄从角色右肩后露出。"""
    parts = []
    sc = loft("Scabbard", [(0.0, 0, 0, 0.007, 0.005), (0.03, 0, 0, 0.02, 0.009), (0.32, 0, 0, 0.023, 0.01), (0.34, 0, 0, 0.023, 0.01)], segs=16)
    sc.data.materials.append(mat("scabbard", 0.4)); parts.append(sc)
    for z0, z1 in ((0.02, 0.05), (0.31, 0.345)):
        ring = loft("ScRing", [(z0, 0, 0, 0.025, 0.012), (z1, 0, 0, 0.025, 0.012)], segs=16)
        ring.data.materials.append(mat("gold", 0.35)); parts.append(ring)
    guard = box("Guard", (0, 0, 0.355), (0.075, 0.026, 0.016)); guard.data.materials.append(mat("gold", 0.35)); parts.append(guard)
    grip = cylinder("Grip", (0, 0, 0.36), (0, 0, 0.445), 0.011, segs=12); grip.data.materials.append(mat("grip")); parts.append(grip)
    pom = ellipsoid("Pommel", (0, 0, 0.455), (0.017, 0.017, 0.017), segs=14, rings=8); pom.data.materials.append(mat("gold", 0.35)); parts.append(pom)
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        for poly in p.data.polygons:
            poly.use_smooth = True
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    sw = bpy.context.view_layer.objects.active; sw.name = "Sword"
    # 斜挂：剑尾在左腰后，剑柄从角色右肩后方高高露出（正面也看得见）
    bottom = Vector((0.115, 0.15, 0.36)); top = Vector((-0.215, 0.125, 0.70))
    q = Vector((0, 0, 1)).rotation_difference((top - bottom).normalized())
    s_ = (top - bottom).length / 0.472
    sw.matrix_world = Matrix.Translation(bottom) @ q.to_matrix().to_4x4() @ Matrix.Scale(s_, 4)
    bpy.context.view_layer.objects.active = sw; sw.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    PARTS.append((sw, rigid("spine_03")))
    top = max((sw.matrix_world @ v.co for v in sw.data.vertices), key=lambda v: v.z)
    # 剑穗：从剑首往下垂
    t0 = top + Vector((0, 0.005, -0.01))
    finish(tube("TasselCord", [tuple(t0), tuple(t0 + Vector((-0.012, 0.01, -0.03))), tuple(t0 + Vector((-0.016, 0.014, -0.055)))], 0.003, segs=6), mat("tassel", 0.7), rigid("spine_03"))
    end = t0 + Vector((-0.016, 0.014, -0.055))
    finish(cylinder("Tassel", tuple(end), tuple(end + Vector((0, 0, -0.045))), 0.004, 0.012, segs=10), mat("tassel", 0.8), rigid("spine_03"))
    finish(ellipsoid("TasselKnot", tuple(end), (0.008, 0.008, 0.008), segs=10, rings=6), mat("gold", 0.4), rigid("spine_03"))


# ============ 骨架 ============
def load_skeleton():
    bpy.ops.import_scene.gltf(filepath=LV_GLB)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    arm.name = "Armature"
    if arm.animation_data:
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
    return arm


ARM_BONE_KEYS = ("clavicle", "upperarm", "lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb")
LEG_BONE_KEYS = ("thigh", "calf", "foot", "ball")


def refit_skeleton(arm):
    """把写实骨架按卡通比例摆位：高度、手臂长度、腿间距。只平移/伸缩，尽量不改骨头朝向。"""
    def mp(name, p):
        x, y, z = p
        nz = pw(Z_MAP, z)
        if any(k in name for k in ARM_BONE_KEYS):
            nx = math.copysign(pw(X_ARM_MAP, abs(x)), x)
            nz = ARM_Z + (z - 0.708) * 0.75
        elif any(k in name for k in LEG_BONE_KEYS):
            nx = x * (LEG_X / 0.044)
        else:
            nx = x
        return Vector((nx, y * 0.85, nz))
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for b in arm.data.edit_bones:
        b.use_connect = False
    rest = {b.name: (b.head.copy(), b.tail.copy(), b.roll) for b in arm.data.edit_bones}
    for b in arm.data.edit_bones:
        h, t, roll = rest[b.name]
        if b.name == "root":
            continue
        b.head = mp(b.name, h); b.tail = mp(b.name, t); b.roll = roll
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in arm.data.bones:
        b.use_deform = not (b.name == "root" or "leaf" in b.name)


def soften_rotation(actions, action_name, bones, keep):
    """把某个动作里某些骨头的转动幅度按比例减弱（keep=0.5 即只保留一半）。
    大头小人跑步时上身前倾太多会把脸埋下去，用它把腰和头的前倾收一收。"""
    act = next((a for a in actions if a.name == action_name), None)
    if not act:
        return 0
    n = 0
    for bone in bones:
        path = f'pose.bones["{bone}"].rotation_quaternion'
        fcs = {fc.array_index: fc for fc in iter_fcurves(act) if fc.data_path == path}
        if len(fcs) != 4 or len({len(fc.keyframe_points) for fc in fcs.values()}) != 1:
            continue
        for i in range(len(fcs[0].keyframe_points)):
            q = Quaternion([fcs[k].keyframe_points[i].co.y for k in range(4)])
            q = Quaternion().slerp(q, keep)
            for k in range(4):
                kp = fcs[k].keyframe_points[i]; d = q[k] - kp.co.y
                kp.co.y = q[k]; kp.handle_left.y += d; kp.handle_right.y += d
        n += 1
    return n


def iter_fcurves(action):
    if hasattr(action, "layers") and len(action.layers):
        for layer in action.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    yield from cb.fcurves
    elif hasattr(action, "fcurves"):
        yield from action.fcurves


def scale_root_motion(actions, k):
    """腿变短了，骨盆的上下/前后位移也要按比例缩小，否则会蹲穿地面或飘起来。"""
    n = 0
    for a in actions:
        for fc in iter_fcurves(a):
            if fc.data_path.endswith(".location"):
                for kp in fc.keyframe_points:
                    kp.co.y *= k; kp.handle_left.y *= k; kp.handle_right.y *= k
                n += 1
    return n


# ============ 合并 + 权重 ============
def bind(arm):
    bone_names = {b.name for b in arm.data.bones}
    for obj, wfn in PARTS:
        groups = {}
        for v in obj.data.vertices:
            p = obj.matrix_world @ v.co
            w = {k: val for k, val in wfn(p).items() if val > 1e-4}
            tot = sum(w.values())
            for bname, val in w.items():
                if bname not in bone_names:
                    raise SystemExit(f"骨头不存在: {bname}")
                groups.setdefault(bname, []).append((v.index, val / tot))
        for bname, items in groups.items():
            vg = obj.vertex_groups.get(bname) or obj.vertex_groups.new(name=bname)
            for idx, val in items:
                vg.add([idx], val, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    for obj, _ in PARTS:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0][0]
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active; body.name = CHAR_ID
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # 合并同色材质
    bpy.ops.object.material_slot_remove_unused()
    body.parent = arm
    m = body.modifiers.new("Armature", "ARMATURE"); m.object = arm
    return body


# ============ 主流程 ============
bpy.ops.wm.read_factory_settings(use_empty=True)
arm = load_skeleton()
actions = [a for a in bpy.data.actions if a.name != "Attack_Ground_Pound"]
for a in list(bpy.data.actions):
    if a.name == "Attack_Ground_Pound":
        bpy.data.actions.remove(a)
refit_skeleton(arm)
log("root-motion curves scaled:", scale_root_motion(actions, HIP_Z / 0.449))
log("run lean softened bones:", soften_rotation(actions, "Run_Anime", ["spine_01", "spine_02", "spine_03", "neck_01", "head"], 0.45))

def build_props():
    props = C.get("props", [])
    if "sword" in props:
        build_sword()
    if "gourd" in props:
        # 铁拐李：腰间紫金大葫芦
        g1 = ellipsoid("GourdBot", (0.145, 0.025, 0.31), (0.055, 0.055, 0.058), segs=20, rings=10)
        finish(g1, mat("gourd", 0.35), rigid("pelvis"))
        g2 = ellipsoid("GourdTop", (0.145, 0.025, 0.39), (0.036, 0.036, 0.038), segs=18, rings=10)
        finish(g2, mat("gourd", 0.35), rigid("pelvis"))
        gn = cylinder("GourdNeck", (0.145, 0.025, 0.42), (0.145, 0.025, 0.445), 0.014, 0.011, segs=10)
        finish(gn, mat("gold", 0.35), rigid("pelvis"))
        gc = loft("GourdCord", [(0.352, 0.145, 0.025, 0.032, 0.032), (0.365, 0.145, 0.025, 0.032, 0.032)], segs=16, cap0=False, cap1=False)
        finish(gc, mat("tassel", 0.6), rigid("pelvis"))
    if "crutch" in props:
        # 铁拐李：背后斜挎玄铁拐
        rod = cylinder("CrutchRod", (0.13, 0.145, 0.24), (-0.18, 0.135, 0.68), 0.014, 0.014, segs=12)
        finish(rod, mat("iron", 0.4), rigid("spine_03"))
        top = cylinder("CrutchTop", (-0.23, 0.135, 0.64), (-0.13, 0.135, 0.72), 0.018, 0.018, segs=12)
        finish(top, mat("iron", 0.4), rigid("spine_03"))
    if "fan" in props:
        # 汉钟离：背后大芭蕉扇
        st = cylinder("FanStem", (0.04, 0.135, 0.34), (-0.14, 0.145, 0.56), 0.011, 0.011, segs=10)
        finish(st, mat("grip", 0.6), rigid("spine_03"))
        leaf = ellipsoid("FanLeaf", (-0.18, 0.155, 0.62), (0.115, 0.016, 0.145), rot=(0.1, 0.55, 0.1), segs=24, rings=12)
        finish(leaf, mat("fan", 0.55), rigid("spine_03"))
        rim = ellipsoid("FanGold", (-0.18, 0.155, 0.62), (0.035, 0.022, 0.035), segs=14, rings=8)
        finish(rim, mat("gold", 0.35), rigid("spine_03"))
    if "drum" in props:
        # 张果老：背后道情渔鼓筒
        p0, p1 = (0.12, 0.15, 0.34), (-0.18, 0.135, 0.66)
        dr = cylinder("FishDrum", p0, p1, 0.038, 0.038, segs=16)
        finish(dr, mat("drum", 0.55), rigid("spine_03"))
        c0 = ellipsoid("DrumCap0", p0, (0.042, 0.042, 0.024), segs=14, rings=8)
        c1 = ellipsoid("DrumCap1", p1, (0.042, 0.042, 0.024), segs=14, rings=8)
        finish(c0, mat("gold", 0.35), rigid("spine_03"))
        finish(c1, mat("gold", 0.35), rigid("spine_03"))
    if "lotus" in props:
        # 何仙姑：肩后探出的青莲仙荷
        st = cylinder("LotusStem", (0.06, 0.135, 0.34), (-0.19, 0.125, 0.68), 0.009, 0.008, segs=10)
        finish(st, mat("stem", 0.6), rigid("spine_03"))
        cx, cy, cz = -0.20, 0.12, 0.70
        core = ellipsoid("LotusCore", (cx, cy, cz), (0.032, 0.032, 0.028), segs=14, rings=8)
        finish(core, mat("gold", 0.4), rigid("spine_03"))
        for k in range(7):
            a = k * 2 * math.pi / 7
            p = ellipsoid(f"LotusPet{k}", (cx + math.cos(a) * 0.048, cy + math.sin(a) * 0.048, cz + 0.015), (0.028, 0.028, 0.052), rot=(math.sin(a) * 0.5, -math.cos(a) * 0.5, 0), segs=12, rings=8)
            finish(p, mat("lotus", 0.45), rigid("spine_03"))
    if "basket" in props:
        # 蓝采和：背后百花仙篮
        bk = loft("Basket", [(0.36, 0, 0.165, 0.058, 0.048), (0.48, 0, 0.175, 0.095, 0.072)], segs=18, cap0=True, cap1=False)
        finish(bk, mat("basket", 0.6), rigid("spine_03"), subdiv=1)
        hd = tube("BasketH", [(-0.085, 0.175, 0.475), (-0.05, 0.175, 0.58), (0.05, 0.175, 0.58), (0.085, 0.175, 0.475)], 0.009, segs=10)
        finish(hd, mat("gold", 0.4), rigid("spine_03"))
        for k, colk in enumerate(("flower1", "flower2", "flower3", "flower1", "flower2")):
            a = k * 2 * math.pi / 5
            fl = ellipsoid(f"BaskFl{k}", (math.cos(a) * 0.045, 0.175 + math.sin(a) * 0.025, 0.50), (0.030, 0.030, 0.028), segs=12, rings=6)
            finish(fl, mat(colk, 0.5), rigid("spine_03"))
    if "flute" in props:
        # 韩湘子：背后碧玉仙笛 + 红穗
        p0, p1 = (0.14, 0.14, 0.36), (-0.21, 0.13, 0.66)
        fl = cylinder("JadeFlute", p0, p1, 0.013, 0.013, segs=12)
        finish(fl, mat("jade", 0.25), rigid("spine_03"))
        tas = cylinder("FluteTas", (-0.21, 0.13, 0.65), (-0.21, 0.13, 0.57), 0.005, 0.013, segs=10)
        finish(tas, mat("tassel", 0.7), rigid("spine_03"))
    if "tablet" in props:
        # 曹国舅：腰间阴阳玉板
        t1 = box("JadeTab1", (-0.132, 0.01, 0.34), (0.016, 0.046, 0.15), rot=(0.1, 0.18, 0.1))
        t2 = box("JadeTab2", (-0.148, 0.02, 0.34), (0.015, 0.044, 0.145), rot=(0.1, 0.24, 0.1))
        finish(t1, mat("jade", 0.25), rigid("pelvis"))
        finish(t2, mat("jade", 0.25), rigid("pelvis"))
    if "badge" in props:
        # 曹国舅：官袍胸前/背后金色补子
        bf = box("CourtBadgeF", (0, -0.088, 0.465), (0.088, 0.012, 0.082))
        bb = box("CourtBadgeB", (0, 0.088, 0.465), (0.088, 0.012, 0.082))
        finish(bf, mat("gold", 0.35), w_torso)
        finish(bb, mat("gold", 0.35), w_torso)


build_head(); build_hair(); build_body(); build_arms(); build_legs()
build_props()
body = bind(arm)
tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
log("parts:", len(PARTS), "tris:", tris, "materials:", len(body.data.materials))

def build_slash_action(arm):
    """在 66 骨骼上真正 K 帧制作专属骨骼挥砍动作 Slash_1（蓄力抬臂 → 扭腰横斩 → 收招）。"""
    act = bpy.data.actions.new(name="Slash_1")
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)

    def set_pose(frame, bone_eulers):
        for bname, degs in bone_eulers.items():
            pb = arm.pose.bones.get(bname)
            if not pb:
                continue
            q = Euler(tuple(math.radians(a) for a in degs), "XYZ").to_quaternion()
            pb.rotation_quaternion = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

    zero = {b: (0, 0, 0) for b in ("spine_01", "spine_02", "spine_03", "head", "clavicle_r", "upperarm_r", "lowerarm_r", "upperarm_l", "lowerarm_l", "thigh_l", "thigh_r")}
    set_pose(1, zero)
    # 蓄力：右肩高举后拉，脊柱向右蓄势
    set_pose(4, {
        "spine_01": (-5, -14, 0), "spine_02": (-5, -16, 0), "spine_03": (0, -12, 0), "head": (0, 28, 0),
        "clavicle_r": (0, -15, 18), "upperarm_r": (-52, 42, -55), "lowerarm_r": (0, 0, -42),
        "upperarm_l": (22, -20, 24), "lowerarm_l": (0, 0, 35),
        "thigh_l": (-10, 0, 0), "thigh_r": (12, 0, 0),
    })
    # 横斩爆发：脊柱疾速左拧前倾，右臂由右上斜劈至左下
    set_pose(9, {
        "spine_01": (12, 18, 0), "spine_02": (10, 22, 0), "spine_03": (6, 16, 0), "head": (-10, -34, 0),
        "clavicle_r": (0, 22, -10), "upperarm_r": (48, -58, 68), "lowerarm_r": (0, 0, -14),
        "upperarm_l": (-28, 25, -28), "lowerarm_l": (0, 0, 22),
        "thigh_l": (16, 0, 0), "thigh_r": (-18, 0, 0),
    })
    # 收招回正
    set_pose(16, zero)
    for fc in iter_fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
    bpy.ops.object.mode_set(mode="OBJECT")
    return act


arm.animation_data_create()
actions.append(build_slash_action(arm))
arm.animation_data.action = next(a for a in actions if a.name.startswith("Idle"))
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True); body.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True,
                          export_animation_mode="ACTIONS", export_optimize_animation_size=True, export_def_bones=True)
log("EXPORTED", OUT, os.path.getsize(OUT) // 1024, "KB")
