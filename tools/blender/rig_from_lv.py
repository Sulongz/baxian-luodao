"""
借吕洞宾的骨架和动作，给一个没绑骨的仙人模型（T 字站姿）自动绑骨，导出游戏能用的 glb。

用法（在项目根目录 baxian-luodao 下运行）：
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
    -P tools/blender/rig_from_lv.py -- <源模型.glb> <输出.glb> [目标三角面数]

做了什么：
  1. 读吕洞宾 glb，只留骨架（66 根骨头）和 7 个动作，丢掉他的网格和多余的球。
  2. 读源模型，按手臂高度整体缩放到和骨架同一尺度。
  3. 按源模型的身形挪骨头：手臂按指尖位置拉伸、腿对准双脚、脊柱和头对准身体中线。
     只平移/沿轴拉伸，不改骨头朝向，这样吕洞宾的动作可以原样套用。
  4. 减面到目标面数（默认 15000）。
  5. 权重：先做一个“体素重建”的封闭替身算自动权重（AI 模型常有破洞，直接算会失败），
     再把权重传到减面后的模型上。
  6. 导出 glb：骨架 + 模型 + 7 个动作，贴图压成 JPEG，最长边不超过 1024。
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Vector

LV_GLB = os.path.join(os.getcwd(), "art/skeleton-src/lvdongbin-mesh2motion.glb")  # 原始骨架，固定来源
args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = args[0], args[1]
TARGET_TRIS = int(args[2]) if len(args) > 2 else 15000
TEX_MAX = 1024


def log(*a):
    print("[rig]", *a, flush=True)


def select_only(objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def world_verts(obj):
    me = obj.data
    co = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    M = np.array(obj.matrix_world)
    return co @ M[:3, :3].T + M[:3, 3]


# ---------- 1. 吕洞宾骨架 ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=LV_GLB)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
for o in list(bpy.data.objects):
    if o.type == "MESH":
        bpy.data.objects.remove(o, do_unlink=True)
arm.name = "Armature"
actions = list(bpy.data.actions)
log("actions:", [a.name for a in actions])
if arm.animation_data:
    arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
bpy.context.view_layer.update()
bones_rest = {b.name: (Vector(b.head_local), Vector(b.tail_local)) for b in arm.data.bones}
ARM_Z_LV = bones_rest["upperarm_l"][0].z
tip_lv = max(t.x for n, (h, t) in bones_rest.items() if n.endswith("_l") and ("hand" in n or "_0" in n))

# ---------- 2. 源模型 ----------
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=SRC)
new = [o for o in bpy.data.objects if o not in before]
meshes = [o for o in new if o.type == "MESH"]
select_only(meshes)
if len(meshes) > 1:
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = "Body"
for o in new:
    if o.type != "MESH" and o.name in bpy.data.objects:
        if o is not body:
            pass
body.parent = None
select_only([body])
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

V = world_verts(body)
xmax = np.abs(V[:, 0]).max()
hand = V[np.abs(V[:, 0]) > xmax - 0.04]
arm_z = float(np.median(hand[:, 2]))
k = arm_z / ARM_Z_LV
log(f"height={V[:,2].max():.3f} span={xmax:.3f} arm_z={arm_z:.3f} scale k={k:.3f}")
body.scale = (1 / k, 1 / k, 1 / k)
bpy.ops.object.transform_apply(scale=True)
V = world_verts(body)
xmax = np.abs(V[:, 0]).max()
zmin = V[:, 2].min()
if abs(zmin) > 1e-4:  # 脚贴地
    body.location.z -= zmin
    bpy.ops.object.transform_apply(location=True)
    V = world_verts(body)

# ---------- 3. 按身形挪骨头 ----------
hand_l = V[V[:, 0] > xmax - 0.04]; hand_r = V[V[:, 0] < -(xmax - 0.04)]
feet = V[V[:, 2] < 0.035]
foot_l = feet[feet[:, 0] > 0]; foot_r = feet[feet[:, 0] < 0]


def mid_y(z, half=0.025, xw=0.12):
    sl = V[(np.abs(V[:, 2] - z) < half) & (np.abs(V[:, 0]) < xw)]
    return float((sl[:, 1].min() + sl[:, 1].max()) / 2) if len(sl) > 20 else None


sx = (xmax - 0.005) / tip_lv
lv_foot_c = lambda s: (bones_rest[f"foot_{s}"][0] + bones_rest[f"ball_{s}"][1]) / 2

select_only([arm])
bpy.ops.object.mode_set(mode="EDIT")
eb = arm.data.edit_bones
for b in eb:
    b.use_connect = False
for b in eb:
    n = b.name
    h, t = bones_rest[n]
    side = "l" if n.endswith("_l") else ("r" if n.endswith("_r") else None)
    is_arm = side and any(s in n for s in ("clavicle", "upperarm", "lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb"))
    is_leg = side and any(s in n for s in ("thigh", "calf", "foot", "ball"))
    if n == "root":
        continue
    if is_arm:
        hv = hand_l if side == "l" else hand_r
        dy = float(np.median(hv[:, 1])) - bones_rest[f"hand_{side}"][0].y
        dz = float(np.median(hv[:, 2])) - bones_rest[f"hand_{side}"][0].z
        f = lambda p: Vector((p.x * sx, p.y + dy, p.z + dz * (min(abs(p.x), 0.25) / 0.25)))
        b.head, b.tail = f(h), f(t)
    elif is_leg:
        fv = foot_l if side == "l" else foot_r
        if len(fv) > 10:
            c = lv_foot_c(side)
            d = Vector((float(fv[:, 0].mean()) - c.x, float((fv[:, 1].min() + fv[:, 1].max()) / 2) - c.y, 0))
            # 大腿根部不跟着横移太多，避免胯部变形
            w = lambda p: max(0.0, min(1.0, (bones_rest[f"thigh_{side}"][0].z - p.z) / 0.2 + 0.3))
            b.head, b.tail = h + d * w(h), t + d * w(t)
    else:  # 脊柱、脖子、头
        my = mid_y(h.z)
        if my is not None:
            d = Vector((0, my - h.y, 0))
            b.head, b.tail = h + d, t + d
    b.roll = arm.data.edit_bones[n].roll
bpy.ops.object.mode_set(mode="OBJECT")
# 不变形的骨头
for b in arm.data.bones:
    if b.name == "root" or b.name.endswith("leaf") or "_leaf_" in b.name:
        b.use_deform = False

# ---------- 4. 焊点 + 减面 ----------
# AI 生成的模型常常每个三角形各用各的顶点（没焊在一起），文件大三倍、减面会裂缝。先把重合的点焊上。
select_only([body])
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
nv0 = len(body.data.vertices)
bpy.ops.mesh.remove_doubles(threshold=1e-5)
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.shade_smooth()
log("weld verts:", nv0, "->", len(body.data.vertices))
tris =sum(len(p.vertices) - 2 for p in body.data.polygons)
if tris > TARGET_TRIS:
    m = body.modifiers.new("dec", "DECIMATE"); m.ratio = TARGET_TRIS / tris
    select_only([body]); bpy.ops.object.modifier_apply(modifier=m.name)
log("tris:", tris, "->", sum(len(p.vertices) - 2 for p in body.data.polygons))

# ---------- 5. 权重（替身算，再传过来）----------
proxy = None
for vs in (0.006, 0.012, 0.018):
    if proxy is not None:
        bpy.data.objects.remove(proxy, do_unlink=True)
    proxy = body.copy(); proxy.data = body.data.copy(); proxy.name = "Proxy"
    bpy.context.collection.objects.link(proxy)
    rm = proxy.modifiers.new("rm", "REMESH"); rm.mode = "VOXEL"; rm.voxel_size = vs
    select_only([proxy]); bpy.ops.object.modifier_apply(modifier=rm.name)
    log(f"proxy verts (voxel={vs}):", len(proxy.data.vertices))
    select_only([proxy, arm], active=arm)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    weighted = sum(1 for v in proxy.data.vertices if v.groups)
    log("proxy weighted verts:", weighted, "/", len(proxy.data.vertices))
    if weighted > len(proxy.data.vertices) * 0.8:
        break
ng = len(proxy.vertex_groups)
log("proxy vertex groups:", ng)
if ng == 0:
    raise SystemExit("自动权重失败")
for vg in proxy.vertex_groups:
    body.vertex_groups.new(name=vg.name)
dt = body.modifiers.new("dt", "DATA_TRANSFER")
dt.object = proxy; dt.use_vert_data = True; dt.data_types_verts = {"VGROUP_WEIGHTS"}
dt.vert_mapping = "POLYINTERP_NEAREST"
dt.layers_vgroup_select_src = "ALL"; dt.layers_vgroup_select_dst = "NAME"
select_only([body]); bpy.ops.object.modifier_apply(modifier=dt.name)
bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
bpy.data.objects.remove(proxy, do_unlink=True)
body.parent = arm
am = body.modifiers.new("Armature", "ARMATURE"); am.object = arm
# 没拿到任何权重的顶点（理论上没有）挂到 pelvis
unw = [v.index for v in body.data.vertices if not v.groups]
if unw:
    body.vertex_groups["pelvis"].add(unw, 1.0, "REPLACE")
log("unweighted verts fixed:", len(unw))

# ---------- 6. 贴图缩小 ----------
for img in bpy.data.images:
    if img.size[0] > TEX_MAX or img.size[1] > TEX_MAX:
        s = TEX_MAX / max(img.size)
        img.scale(int(img.size[0] * s), int(img.size[1] * s))
        log("texture scaled:", img.name, tuple(img.size))

# 游戏用不上的动作不导出（clipnames.js 里有 Chop_Tree 时不会用砸地动作），省体积
DROP_ACTIONS = {"Attack_Ground_Pound"}
for a in list(actions):
    if a.name in DROP_ACTIONS:
        actions.remove(a); bpy.data.actions.remove(a)
# 骨架动作恢复成第一个（导出全部）
arm.animation_data_create()
arm.animation_data.action = next((a for a in actions if a.name.startswith("Idle")), actions[0])

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
select_only([arm, body], active=arm)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", use_selection=True,
    export_animation_mode="ACTIONS", export_image_format="JPEG", export_image_quality=85,
    export_apply=False, export_optimize_animation_size=True, export_def_bones=True,
)
log("EXPORTED", OUT, os.path.getsize(OUT) // 1024, "KB")
