"""
用 Blender 生成带程序化高清贴图（青苔石纹、做旧木板纹、琉璃瓦楞纹、树皮与菌斑纹）与自动 UV 映射的
国风地标建筑与高精采集道具（彻底告别纯色积木）：
  - landmarks/pavilion.glb   桃林八角飞檐凉亭
  - landmarks/bridge.glb     溪谷红栏木石拱桥
  - landmarks/shrine.glb     山腰青苔仙石古碑祭坛
  - props_hq/jade_hq.glb, cinnabar_hq.glb, copper_hq.glb, iron_hq.glb,
             mushroom_hq.glb, herb_hq.glb, thunderwood_hq.glb
"""
import bpy
import math
import os
import sys
import random
from mathutils import Euler

argv = sys.argv
BASE_OUT = argv[argv.index("--") + 1] if "--" in argv else os.path.join(os.getcwd(), "game-3d/assets/models")
LM_DIR = os.path.join(BASE_OUT, "landmarks")
PR_DIR = os.path.join(BASE_OUT, "props_hq")
os.makedirs(LM_DIR, exist_ok=True)
os.makedirs(PR_DIR, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb2lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h):
    return tuple(srgb2lin(((h >> s) & 255) / 255.0) for s in (16, 8, 0))


def make_proc_tex(name, kind, size=256, seed=1):
    img = bpy.data.images.new(name, width=size, height=size)
    rng = random.Random(seed)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            n1 = math.sin(u * 18.8 + math.sin(v * 12.5 + seed)) * math.cos(v * 18.8 + math.cos(u * 12.5)) * 0.5 + 0.5
            n2 = math.sin(u * 48.0 + v * 36.0) * 0.5 + 0.5
            g_noise = (rng.random() - 0.5) * 0.12
            if kind == "moss_stone":
                base = 0.42 + n1 * 0.15 + n2 * 0.06 + g_noise
                r, g, b = base * 0.96, base * 0.97, base * 0.92
                m = max(0.0, min(1.0, (n1 * 0.72 + n2 * 0.28 - 0.56) * 2.8))
                r = r * (1 - m) + 0.15 * m
                g = g * (1 - m) + 0.30 * m
                b = b * (1 - m) + 0.12 * m
            elif kind == "dark_rock":
                base = 0.22 + n1 * 0.14 + n2 * 0.07 + g_noise
                r, g, b = base * 0.94, base * 0.96, base * 1.04
            elif kind == "wood_plank":
                grain = math.sin(v * 65.0 + math.sin(u * 10.0) * 1.8) * 0.5 + 0.5
                plank = 0.85 if (int(v * 6) % 2 == 0) else 1.0
                seam = 0.45 if abs((v * 6) % 1 - 0.5) > 0.47 else 1.0
                base = (0.34 + grain * 0.14 + g_noise * 0.6) * plank * seam
                r, g, b = base * 1.15, base * 0.76, base * 0.46
            elif kind == "jade_tile":
                ridge = math.sin(u * 62.8) * 0.5 + 0.5
                row = 0.75 + 0.25 * math.sin(v * 31.4)
                r = (0.08 + ridge * 0.05) * row
                g = (0.28 + ridge * 0.16 + n1 * 0.06) * row
                b = (0.25 + ridge * 0.14) * row
            elif kind == "lacquer_red":
                streak = math.sin(v * 40.0 + u * 6.0) * 0.04 + g_noise * 0.5
                r, g, b = 0.56 + streak, 0.11 + streak * 0.4, 0.09 + streak * 0.3
            elif kind == "char_bark":
                ridge = math.sin(u * 54.0 + math.sin(v * 14.0) * 2.0) * 0.5 + 0.5
                base = 0.12 + ridge * 0.14 + g_noise * 0.5
                r, g, b = base * 1.1, base * 0.9, base * 0.82
            else:
                r, g, b = 0.6, 0.6, 0.6
            idx = (y * size + x) * 4
            px[idx] = max(0.0, min(1.0, r))
            px[idx + 1] = max(0.0, min(1.0, g))
            px[idx + 2] = max(0.0, min(1.0, b))
            px[idx + 3] = 1.0
    img.pixels = px
    img.pack()
    return img


def tex_mat(name, kind, rough=0.82, metal=0.0, seed=1):
    img = make_proc_tex(name + "_Tex", kind, 256, seed)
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


def mat(name, hex_col, rough=0.55, metal=0.0, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*hex_rgb(hex_col), 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit is not None and "Emission Color" in b.inputs:
        b.inputs["Emission Color"].default_value = (*hex_rgb(emit), 1.0)
        b.inputs["Emission Strength"].default_value = emit_str
    return m


def add_mesh(name, kind, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), m=None, sub=0, bevel=0.0, smooth=True, **kw):
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=kw.get("seg", 16), ring_count=kw.get("rings", 10), radius=1.0, location=loc)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get("seg", 12), radius=1.0, depth=1.0, location=loc)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=kw.get("seg", 12), radius1=1.0, radius2=kw.get("r2", 0.0), depth=1.0, location=loc)
    elif kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(major_radius=kw.get("maj", 1.0), minor_radius=kw.get("min", 0.15), major_segments=kw.get("seg", 24), minor_segments=10, location=loc)
    elif kind == "ico":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=kw.get("subd", 1), radius=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = Euler(rot, "XYZ")
    o.scale = scale
    if m is not None:
        o.data.materials.append(m)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        bm = o.modifiers.new("Bev", "BEVEL"); bm.width = bevel; bm.segments = 2
        bpy.ops.object.modifier_apply(modifier=bm.name)
    if sub > 0:
        mod = o.modifiers.new("Sub", "SUBSURF"); mod.levels = sub; mod.render_levels = sub
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        bpy.ops.object.shade_smooth()
    else:
        bpy.ops.object.shade_flat()
    return o


def export_objs(objs, out_path, uv_size=1.6):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=uv_size)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", use_selection=True, export_image_format="JPEG", export_image_quality=88)
    print(f"[hq] Exported {out_path} ({os.path.getsize(out_path) // 1024} KB)", flush=True)


def build_pavilion():
    reset()
    m_stone = tex_mat("PavStone", "moss_stone", 0.85, seed=11)
    m_red = tex_mat("PavRed", "lacquer_red", 0.42, seed=12)
    m_tile = tex_mat("PavTile", "jade_tile", 0.34, 0.14, seed=13)
    m_wood = tex_mat("PavWood", "wood_plank", 0.72, seed=14)
    m_gold = mat("PavGold", 0xE6BD5A, 0.25, 0.78, emit=0x705010, emit_str=0.25)
    m_lamp = mat("PavLamp", 0xFF8C42, 0.28, emit=0xFF7028, emit_str=2.3)

    objs = []
    objs.append(add_mesh("base1", "cyl", (0, 0, 0.18), scale=(3.6, 3.6, 0.36), m=m_stone, seg=8, bevel=0.04, smooth=False))
    objs.append(add_mesh("base2", "cyl", (0, 0, 0.48), scale=(3.18, 3.18, 0.32), m=m_stone, seg=8, bevel=0.04, smooth=False))
    for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        sx, sy = math.sin(a) * 3.4, math.cos(a) * 3.4
        objs.append(add_mesh(f"step_{a:.1f}", "cube", (sx, sy, 0.16), rot=(0, 0, -a), scale=(1.55, 0.82, 0.32), m=m_stone, bevel=0.03, smooth=False))
    R = 2.48
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        px, py = math.cos(a) * R, math.sin(a) * R
        objs.append(add_mesh(f"pbase_{k}", "cyl", (px, py, 0.74), scale=(0.25, 0.25, 0.22), m=m_stone, seg=8, bevel=0.02))
        objs.append(add_mesh(f"pil_{k}", "cyl", (px, py, 2.28), scale=(0.155, 0.155, 2.95), m=m_red, seg=14))
        objs.append(add_mesh(f"pcap_{k}", "cyl", (px, py, 3.72), scale=(0.24, 0.24, 0.18), m=m_gold, seg=8))
        if k % 2 == 1:
            a2 = (k + 1) * math.pi / 4 + math.pi / 8
            mx, my = (px + math.cos(a2) * R) * 0.5, (py + math.sin(a2) * R) * 0.5
            ang = math.atan2(math.sin(a2) - math.sin(a), math.cos(a2) - math.cos(a))
            objs.append(add_mesh(f"rail_{k}", "cube", (mx, my, 1.15), rot=(0, 0, ang), scale=(1.78, 0.12, 0.14), m=m_red, bevel=0.015, smooth=False))
            objs.append(add_mesh(f"seat_{k}", "cube", (mx, my, 0.92), rot=(0, 0, ang), scale=(1.78, 0.38, 0.09), m=m_wood, bevel=0.015, smooth=False))
    objs.append(add_mesh("beam", "torus", (0, 0, 3.76), scale=(1, 1, 0.8), maj=R, min=0.14, seg=8, m=m_red, smooth=False))
    objs.append(add_mesh("roof1", "cone", (0, 0, 4.45), scale=(4.15, 4.15, 1.38), r2=0.44, m=m_tile, seg=8, bevel=0.03, smooth=False))
    objs.append(add_mesh("roof_neck", "cyl", (0, 0, 5.18), scale=(1.88, 1.88, 0.34), m=m_red, seg=8, smooth=False))
    objs.append(add_mesh("roof2", "cone", (0, 0, 5.95), scale=(2.58, 2.58, 1.34), r2=0.12, m=m_tile, seg=8, bevel=0.02, smooth=False))
    for k in range(8):
        a = k * math.pi / 4
        rx, ry = math.cos(a) * 3.88, math.sin(a) * 3.88
        objs.append(add_mesh(f"eave_{k}", "cone", (rx, ry, 3.92), rot=(0, math.radians(-58), a), scale=(0.14, 0.14, 0.68), m=m_gold, seg=6))
        if k % 2 == 0:
            lx, ly = math.cos(a) * 3.05, math.sin(a) * 3.05
            objs.append(add_mesh(f"lcord_{k}", "cyl", (lx, ly, 3.60), scale=(0.015, 0.015, 0.45), m=m_gold, seg=6))
            objs.append(add_mesh(f"lbody_{k}", "sphere", (lx, ly, 3.22), scale=(0.20, 0.20, 0.24), m=m_lamp, seg=12, rings=8))
            objs.append(add_mesh(f"ltop_{k}", "cyl", (lx, ly, 3.44), scale=(0.10, 0.10, 0.06), m=m_gold, seg=8))
    objs.append(add_mesh("fin1", "sphere", (0, 0, 6.72), scale=(0.26, 0.26, 0.24), m=m_gold, seg=14, rings=10))
    objs.append(add_mesh("fin2", "sphere", (0, 0, 7.04), scale=(0.16, 0.16, 0.18), m=m_gold, seg=12, rings=8))
    objs.append(add_mesh("fin3", "cone", (0, 0, 7.36), scale=(0.08, 0.08, 0.42), m=m_gold, seg=8))
    objs.append(add_mesh("tab_leg", "cyl", (0, 0, 0.96), scale=(0.24, 0.24, 0.68), m=m_stone, seg=10))
    objs.append(add_mesh("tab_top", "cyl", (0, 0, 1.34), scale=(0.76, 0.76, 0.12), m=m_stone, seg=16, bevel=0.02))
    export_objs(objs, os.path.join(LM_DIR, "pavilion.glb"), uv_size=2.2)


def build_bridge():
    reset()
    m_wood = tex_mat("BrWood", "wood_plank", 0.78, seed=21)
    m_stone = tex_mat("BrStone", "moss_stone", 0.86, seed=22)
    m_red = tex_mat("BrRed", "lacquer_red", 0.46, seed=23)
    m_gold = mat("BrGold", 0xE6BD5A, 0.28, 0.75)

    objs = []
    N = 17
    for i in range(N):
        t = (i / (N - 1)) * 2 - 1
        y = t * 4.5
        z = 0.85 * (1 - t * t) + 0.12
        slope = math.atan(-1.7 * t / 4.5)
        objs.append(add_mesh(f"plank_{i}", "cube", (0, y, z), rot=(slope, 0, 0), scale=(3.05, 0.56, 0.17), m=m_wood, bevel=0.015, smooth=False))
        if i % 2 == 0:
            for s in (-1, 1):
                px = s * 1.46
                objs.append(add_mesh(f"post_{i}_{s}", "cyl", (px, y, z + 0.58), scale=(0.088, 0.088, 1.08), m=m_red, seg=8))
                objs.append(add_mesh(f"knob_{i}_{s}", "sphere", (px, y, z + 1.16), scale=(0.115, 0.115, 0.125), m=m_gold, seg=10, rings=8))
    for i in range(N - 1):
        t0, t1 = (i / (N - 1)) * 2 - 1, ((i + 1) / (N - 1)) * 2 - 1
        y0, y1 = t0 * 4.5, t1 * 4.5
        z0, z1 = 0.85 * (1 - t0 * t0) + 0.12, 0.85 * (1 - t1 * t1) + 0.12
        ang = math.atan2(z1 - z0, y1 - y0)
        seg_l = math.hypot(y1 - y0, z1 - z0) + 0.08
        for s in (-1, 1):
            objs.append(add_mesh(f"hrail_{i}_{s}", "cube", (s * 1.46, (y0 + y1) * 0.5, (z0 + z1) * 0.5 + 0.96), rot=(ang, 0, 0), scale=(0.13, seg_l, 0.13), m=m_red, bevel=0.015, smooth=False))
            objs.append(add_mesh(f"mrail_{i}_{s}", "cube", (s * 1.46, (y0 + y1) * 0.5, (z0 + z1) * 0.5 + 0.52), rot=(ang, 0, 0), scale=(0.085, seg_l, 0.085), m=m_red, smooth=False))
            objs.append(add_mesh(f"arch_{i}_{s}", "cube", (s * 1.40, (y0 + y1) * 0.5, (z0 + z1) * 0.5 - 0.18), rot=(ang, 0, 0), scale=(0.28, seg_l, 0.34), m=m_stone, bevel=0.02, smooth=False))
    for sy in (-4.55, 4.55):
        objs.append(add_mesh(f"abut_{sy}", "cube", (0, sy, -0.18), scale=(3.45, 1.15, 0.92), m=m_stone, bevel=0.04, smooth=False))
    export_objs(objs, os.path.join(LM_DIR, "bridge.glb"), uv_size=1.8)


def build_shrine():
    reset()
    m_stone = tex_mat("ShrStone", "moss_stone", 0.85, seed=31)
    m_dark = tex_mat("ShrDark", "dark_rock", 0.72, seed=32)
    m_gold = mat("ShrGold", 0xE6C05E, 0.26, 0.78, emit=0x906818, emit_str=0.5)
    m_jade = mat("ShrJade", 0x74F0C0, 0.18, 0.1, emit=0x30C890, emit_str=2.2)

    objs = []
    objs.append(add_mesh("plinth1", "cyl", (0, 0, 0.18), scale=(2.45, 2.45, 0.36), m=m_stone, seg=8, bevel=0.04, smooth=False))
    objs.append(add_mesh("plinth2", "cyl", (0, 0, 0.46), scale=(1.82, 1.82, 0.24), m=m_dark, seg=8, bevel=0.03, smooth=False))
    objs.append(add_mesh("ring", "torus", (0, 0, 0.60), maj=1.45, min=0.045, seg=24, m=m_gold))
    objs.append(add_mesh("stele_base", "cube", (0, 0, 0.85), scale=(1.15, 0.58, 0.54), m=m_stone, bevel=0.04, smooth=False))
    objs.append(add_mesh("stele", "cube", (0, 0, 2.05), scale=(0.84, 0.26, 2.02), m=m_dark, bevel=0.03, smooth=False))
    objs.append(add_mesh("stele_top", "cyl", (0, 0, 3.05), rot=(math.pi / 2, 0, 0), scale=(0.42, 0.42, 0.26), m=m_dark, seg=16))
    objs.append(add_mesh("glyph", "cube", (0, -0.14, 2.1), scale=(0.24, 0.04, 1.38), m=m_gold, smooth=False))
    objs.append(add_mesh("halo", "torus", (0, 0, 3.58), rot=(math.pi / 2, 0, 0), maj=0.54, min=0.045, seg=24, m=m_jade))
    objs.append(add_mesh("orb", "ico", (0, 0, 3.58), scale=(0.22, 0.22, 0.28), m=m_jade, subd=1, smooth=False))
    export_objs(objs, os.path.join(LM_DIR, "shrine.glb"), uv_size=1.6)


def build_crystal_cluster(out_name, rock_kind, gem_hex, emit_hex, emit_str, tall=1.0, seed=40):
    reset()
    m_rock = tex_mat("Rock", rock_kind, 0.86, seed=seed)
    m_gem = mat("Gem", gem_hex, 0.16, 0.18, emit=emit_hex, emit_str=emit_str)
    objs = [
        add_mesh("base1", "ico", (0, 0, 0.12), scale=(0.50, 0.44, 0.24), m=m_rock, subd=1, smooth=False),
        add_mesh("base2", "ico", (0.24, 0.14, 0.08), scale=(0.30, 0.25, 0.17), m=m_rock, subd=1, smooth=False),
    ]
    specs = [
        (0.0, 0.0, 0.42, 0.06, -0.05, 0.13, 0.74 * tall),
        (0.18, 0.10, 0.34, 0.28, 0.24, 0.10, 0.56 * tall),
        (-0.18, 0.12, 0.32, 0.25, -0.32, 0.10, 0.52 * tall),
        (0.12, -0.18, 0.30, -0.35, 0.22, 0.09, 0.48 * tall),
        (-0.14, -0.15, 0.26, -0.32, -0.28, 0.085, 0.42 * tall),
        (0.28, -0.04, 0.22, 0.1, 0.48, 0.075, 0.34 * tall),
    ]
    for i, (x, y, z, rx, ry, r, h) in enumerate(specs):
        objs.append(add_mesh(f"c_{i}", "cyl", (x, y, z), rot=(rx, ry, i), scale=(r, r, h), m=m_gem, seg=6, smooth=False))
        objs.append(add_mesh(f"t_{i}", "cone", (x + math.sin(ry) * h * 0.55, y - math.sin(rx) * h * 0.55, z + h * 0.58), rot=(rx, ry, i), scale=(r, r, r * 2.2), m=m_gem, seg=6, smooth=False))
    export_objs(objs, os.path.join(PR_DIR, out_name), uv_size=0.9)


def build_ore(out_name, rock_kind, ore_hex, emit_hex, seed=50):
    reset()
    m_rock = tex_mat("OreRock", rock_kind, 0.85, seed=seed)
    m_ore = mat("OreMetal", ore_hex, 0.20, 0.88, emit=emit_hex, emit_str=0.5)
    objs = [
        add_mesh("b1", "ico", (0, 0, 0.24), scale=(0.58, 0.50, 0.38), m=m_rock, subd=1, smooth=False),
        add_mesh("b2", "ico", (-0.32, 0.18, 0.16), scale=(0.34, 0.30, 0.24), m=m_rock, subd=1, smooth=False),
    ]
    for i in range(9):
        a = i * 2.1; r = 0.26 + (i % 3) * 0.09
        objs.append(add_mesh(f"v_{i}", "ico", (math.cos(a) * r, math.sin(a) * r, 0.22 + (i % 3) * 0.12), rot=(i, i * 0.7, 0), scale=(0.11, 0.09, 0.12), m=m_ore, subd=0, smooth=False))
    export_objs(objs, os.path.join(PR_DIR, out_name), uv_size=0.9)


def build_thunderwood_hq():
    reset()
    m_bark = tex_mat("TWBark", "char_bark", 0.9, seed=60)
    m_zap = mat("TWZap", 0x90E2FF, 0.15, emit=0x48B8FF, emit_str=2.6)
    objs = [
        add_mesh("tr1", "cyl", (0, 0, 0.58), rot=(0.08, -0.06, 0), scale=(0.24, 0.22, 1.25), m=m_bark, seg=9, smooth=False),
        add_mesh("br1", "cyl", (0.24, 0.05, 1.18), rot=(0.15, 0.65, 0), scale=(0.10, 0.09, 0.65), m=m_bark, seg=7, smooth=False),
        add_mesh("br2", "cyl", (-0.20, -0.08, 1.05), rot=(-0.2, -0.58, 0), scale=(0.09, 0.08, 0.55), m=m_bark, seg=7, smooth=False),
        add_mesh("core", "ico", (0, 0, 1.22), scale=(0.14, 0.14, 0.22), m=m_zap, subd=0, smooth=False),
    ]
    for k in range(4):
        a = k * 1.57
        objs.append(add_mesh(f"z_{k}", "cube", (math.cos(a) * 0.23, math.sin(a) * 0.23, 0.35 + k * 0.22), rot=(0.3, -0.35, a), scale=(0.04, 0.04, 0.42), m=m_zap, smooth=False))
    export_objs(objs, os.path.join(PR_DIR, "thunderwood_hq.glb"), uv_size=1.0)


if __name__ == "__main__":
    build_pavilion()
    build_bridge()
    build_shrine()
    build_crystal_cluster("jade_hq.glb", "moss_stone", 0x8AF4C8, 0x26C888, 2.3, tall=1.15, seed=41)
    build_crystal_cluster("cinnabar_hq.glb", "dark_rock", 0xFF4236, 0xE81E14, 2.6, tall=1.1, seed=42)
    build_ore("copper_hq.glb", "moss_stone", 0xE29248, 0x904810, seed=51)
    build_ore("iron_hq.glb", "dark_rock", 0xA8B8C8, 0x304860, seed=52)
    build_thunderwood_hq()
    print("[hq] All textured landmarks and props rebuilt!", flush=True)
