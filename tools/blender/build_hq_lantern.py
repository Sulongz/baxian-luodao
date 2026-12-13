"""
用 Blender 精雕带程序化青苔石纹贴图与木格窗的国风莲花座石灯笼，导出至 game-3d/assets/models/landmarks/lantern.glb。
"""
import bpy
import bmesh
import math
import os
import sys
import random
from mathutils import Vector, Euler

argv = sys.argv
OUT = argv[argv.index("--") + 1] if "--" in argv else os.path.join(os.getcwd(), "game-3d/assets/models/landmarks/lantern.glb")
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_stone_tex(name, size=256, moss=0.35):
    img = bpy.data.images.new(name, width=size, height=size)
    rng = random.Random(42 if moss > 0.2 else 7)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            # 多频石材斑驳 + 青苔渐变
            n1 = math.sin(u * 18.8 + math.sin(v * 12.5)) * math.cos(v * 18.8 + math.cos(u * 12.5)) * 0.5 + 0.5
            n2 = math.sin(u * 50.2 + v * 37.6) * 0.5 + 0.5
            grain = (rng.random() - 0.5) * 0.14
            base = 0.36 + n1 * 0.14 + n2 * 0.06 + grain
            r, g, b = base * 0.96, base * 0.97, base * 0.93
            # 青苔斑块
            m_mask = max(0.0, (n1 * 0.7 + n2 * 0.3 - (0.72 - moss * 0.45)) * 3.0)
            m_mask = min(1.0, m_mask)
            r = r * (1 - m_mask) + 0.14 * m_mask
            g = g * (1 - m_mask) + 0.28 * m_mask
            b = b * (1 - m_mask) + 0.11 * m_mask
            idx = (y * size + x) * 4
            px[idx] = max(0.0, min(1.0, r))
            px[idx + 1] = max(0.0, min(1.0, g))
            px[idx + 2] = max(0.0, min(1.0, b))
            px[idx + 3] = 1.0
    img.pixels = px
    img.pack()
    return img


def make_textured_mat(name, img, rough=0.84, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m


def make_simple_mat(name, rgba, rough=0.5, metal=0.0, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = emit
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return m


img_stone = make_stone_tex("MossyStone", 256, moss=0.38)
m_stone = make_textured_mat("StoneMat", img_stone, rough=0.88)
m_wood = make_simple_mat("DarkWood", (0.16, 0.08, 0.05, 1.0), rough=0.62)
m_bronze = make_simple_mat("Bronze", (0.48, 0.36, 0.16, 1.0), rough=0.38, metal=0.72)
m_paper = make_simple_mat("WarmPaper", (1.0, 0.86, 0.56, 1.0), rough=0.35, emit=(1.0, 0.68, 0.25, 1.0), emit_str=2.2)


def add_part(name, kind, loc, rot=(0, 0, 0), scale=(1, 1, 1), mat=m_stone, seg=6, bevel=0.02, smooth=False, **kw):
    if kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=1.0, depth=1.0, location=loc)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=1.0, radius2=kw.get("r2", 0.0), depth=1.0, location=loc)
    elif kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=10, radius=1.0, location=loc)
    elif kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = Euler(rot, "XYZ")
    o.scale = scale
    o.data.materials.append(mat)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        b = o.modifiers.new("Bev", "BEVEL")
        b.width = bevel; b.segments = 2
        bpy.ops.object.modifier_apply(modifier=b.name)
    if smooth:
        bpy.ops.object.shade_smooth()
    else:
        bpy.ops.object.shade_flat()
    return o


objs = []
# 1. 双层倒角六角青石基座 + 莲花仰瓣座
objs.append(add_part("base1", "cyl", (0, 0, 0.10), scale=(0.48, 0.48, 0.20), mat=m_stone, seg=6, bevel=0.025))
objs.append(add_part("base2", "cyl", (0, 0, 0.25), scale=(0.36, 0.36, 0.12), mat=m_stone, seg=6, bevel=0.02))
for k in range(6):
    a = k * math.pi / 3
    objs.append(add_part(f"pet_{k}", "sphere", (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.34), rot=(0, 0, a), scale=(0.11, 0.08, 0.09), mat=m_stone, seg=10, bevel=0, smooth=True))

# 2. 雕花石柱 + 上莲台
objs.append(add_part("shaft", "cyl", (0, 0, 0.78), scale=(0.155, 0.155, 0.88), mat=m_stone, seg=6, bevel=0.015))
objs.append(add_part("ring", "cyl", (0, 0, 0.78), scale=(0.19, 0.19, 0.08), mat=m_stone, seg=6, bevel=0.015))
objs.append(add_part("tray1", "cone", (0, 0, 1.24), scale=(0.20, 0.20, 0.14), r2=1.9, mat=m_stone, seg=6, bevel=0.015))
objs.append(add_part("tray2", "cyl", (0, 0, 1.34), scale=(0.39, 0.39, 0.09), mat=m_stone, seg=6, bevel=0.018))

# 3. 镂空红木花格灯室 + 温暖宣纸灯芯
objs.append(add_part("core", "cyl", (0, 0, 1.62), scale=(0.21, 0.21, 0.44), mat=m_paper, seg=6, bevel=0, smooth=False))
for k in range(6):
    a = k * math.pi / 3
    px, py = math.cos(a) * 0.245, math.sin(a) * 0.245
    objs.append(add_part(f"bar_{k}", "cyl", (px, py, 1.62), scale=(0.032, 0.032, 0.48), mat=m_wood, seg=8, bevel=0.005))
    a2 = (k + 1) * math.pi / 3
    mx, my = (px + math.cos(a2) * 0.245) * 0.5, (py + math.sin(a2) * 0.245) * 0.5
    ang = math.atan2(math.sin(a2) - math.sin(a), math.cos(a2) - math.cos(a))
    objs.append(add_part(f"cross_{k}", "cube", (mx, my, 1.62), rot=(0, 0, ang), scale=(0.24, 0.025, 0.028), mat=m_wood, bevel=0.004))

# 4. 翘角飞檐石亭顶 + 青铜葫芦宝珠
objs.append(add_part("roof1", "cone", (0, 0, 1.98), scale=(0.58, 0.58, 0.30), r2=0.42, mat=m_stone, seg=6, bevel=0.015))
objs.append(add_part("roof2", "cone", (0, 0, 2.20), scale=(0.30, 0.30, 0.20), r2=0.22, mat=m_stone, seg=6, bevel=0.012))
for k in range(6):
    a = k * math.pi / 3
    objs.append(add_part(f"eave_{k}", "cone", (math.cos(a) * 0.52, math.sin(a) * 0.52, 1.92), rot=(0, math.radians(-56), a), scale=(0.055, 0.055, 0.20), mat=m_stone, seg=6, bevel=0))
objs.append(add_part("fin1", "sphere", (0, 0, 2.36), scale=(0.09, 0.09, 0.09), mat=m_bronze, seg=12, bevel=0, smooth=True))
objs.append(add_part("fin2", "cone", (0, 0, 2.48), scale=(0.045, 0.045, 0.16), mat=m_bronze, seg=8, bevel=0, smooth=True))

# 合并并自动立方体 UV 投影，让青苔石纹贴图均匀覆盖每一面
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
lan = bpy.context.active_object
lan.name = "StoneLantern"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.cube_project(cube_size=1.2)
bpy.ops.object.mode_set(mode="OBJECT")

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_image_format="JPEG", export_image_quality=88)
print(f"[lantern] Exported {OUT} ({os.path.getsize(OUT) // 1024} KB)", flush=True)
