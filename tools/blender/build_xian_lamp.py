"""
Build an ornate Xianxia Lotus Bronze & Jade Xian Lamp (仙灯) with embedded procedural PBR textures.
Exports to game-3d/assets/models/landmarks/xian_lamp.glb
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix

OUT_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "game-3d", "assets", "models", "landmarks", "xian_lamp.glb")
)
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_tex(name, c_light, c_dark, size=128, seed=11, freq=14.0):
    img = bpy.data.images.new(name, width=size, height=size)
    rng = random.Random(seed)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            n1 = math.sin(u * freq + math.sin(v * freq * 0.7)) * math.cos(v * freq + math.cos(u * freq * 0.8)) * 0.5 + 0.5
            n2 = math.sin(u * freq * 2.5 + v * freq * 1.9) * 0.5 + 0.5
            t = max(0.0, min(1.0, n1 * 0.65 + n2 * 0.25 + (rng.random() - 0.5) * 0.16))
            idx = (y * size + x) * 4
            px[idx] = c_dark[0] * (1 - t) + c_light[0] * t
            px[idx + 1] = c_dark[1] * (1 - t) + c_light[1] * t
            px[idx + 2] = c_dark[2] * (1 - t) + c_light[2] * t
            px[idx + 3] = 1.0
    img.pixels = px
    img.pack()
    return img


def make_pbr_mat(name, img, rough=0.45, metal=0.2, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return m


def add_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    # Box-project UVs cleanly
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.2)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    return obj


mat_stone = make_pbr_mat("XL_Stone", make_tex("XL_StoneImg", (0.64, 0.66, 0.62), (0.36, 0.39, 0.36), seed=1), rough=0.86, metal=0.0)
mat_bronze = make_pbr_mat("XL_Bronze", make_tex("XL_BronzeImg", (0.58, 0.42, 0.20), (0.24, 0.18, 0.10), seed=2), rough=0.38, metal=0.76)
mat_gold = make_pbr_mat("XL_Gold", make_tex("XL_GoldImg", (0.96, 0.78, 0.34), (0.66, 0.48, 0.16), seed=3), rough=0.26, metal=0.88)
mat_red = make_pbr_mat("XL_Lacquer", make_tex("XL_RedImg", (0.72, 0.16, 0.12), (0.44, 0.08, 0.06), seed=4), rough=0.30, metal=0.05)
mat_jade = make_pbr_mat(
    "XL_JadeCore", make_tex("XL_JadeImg", (0.68, 1.0, 0.86), (0.28, 0.82, 0.64), seed=5),
    rough=0.16, metal=0.05, emit=(0.35, 1.0, 0.74), emit_str=2.4
)

# 1. Octagonal carved stone base (2 tiers)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.58, radius2=0.49, depth=0.18, matrix=Matrix.Translation((0, 0, 0.09)))
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.42, radius2=0.35, depth=0.16, matrix=Matrix.Translation((0, 0, 0.25)))
add_obj("BaseStone", bm, mat_stone)

# 2. Red-lacquer pillar + gold collar rings
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.115, radius2=0.088, depth=1.35, matrix=Matrix.Translation((0, 0, 1.00)))
add_obj("Pillar", bm, mat_red)

bm = bmesh.new()
for z, r in [(0.36, 0.155), (0.72, 0.128), (1.28, 0.118), (1.66, 0.145)]:
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=r, radius2=r * 0.94, depth=0.07, matrix=Matrix.Translation((0, 0, z)))
add_obj("PillarRings", bm, mat_gold)

# 3. Blooming gilded lotus tray
bm = bmesh.new()
for i in range(8):
    a = (i / 8) * math.tau
    m = Matrix.Translation((0, 0, 1.72)) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0.20, 0, 0.04)) @ Matrix.Rotation(-0.55, 4, "Y")
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.12, matrix=m @ Matrix.Diagonal((1.4, 0.85, 0.28, 1.0)))
add_obj("LotusTray", bm, mat_gold)

# 4. Hexagonal bronze lantern cage
bm = bmesh.new()
for i in range(6):
    a = (i / 6) * math.tau
    cx, cy = math.cos(a) * 0.28, math.sin(a) * 0.28
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.022, radius2=0.020, depth=0.62, matrix=Matrix.Translation((cx, cy, 2.08)))
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.32, radius2=0.32, depth=0.05, matrix=Matrix.Translation((0, 0, 1.78)))
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.35, radius2=0.29, depth=0.07, matrix=Matrix.Translation((0, 0, 2.38)))
add_obj("LanternCage", bm, mat_bronze)

# 5. Pagoda eaves roof + gilded spire finial
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.54, radius2=0.22, depth=0.22, matrix=Matrix.Translation((0, 0, 2.52)))
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.22, radius2=0.04, depth=0.18, matrix=Matrix.Translation((0, 0, 2.71)))
add_obj("LampRoof", bm, mat_bronze)

bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.08, matrix=Matrix.Translation((0, 0, 2.86)))
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.045, radius2=0.008, depth=0.18, matrix=Matrix.Translation((0, 0, 3.00)))
add_obj("RoofFinial", bm, mat_gold)

# 6. Levitating luminous Jade Spirit Crystal inside cage (centered at origin so Three.js can bob & spin it cleanly!)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.19, matrix=Matrix.Diagonal((0.85, 0.85, 1.38, 1.0)))
jade_obj = add_obj("JadeCore", bm, mat_jade)
jade_obj.location = (0, 0, 2.08)

bpy.ops.export_scene.gltf(
    filepath=OUT_PATH,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_materials="EXPORT",
)
print("Exported PBR Xian Lamp to:", OUT_PATH)
