"""
Build a stylized Xianxia Erlang Shen / Yang Jian (二郎神 · 杨戬) BOSS model with embedded PBR textures.
Exports to game-3d/assets/models/boss/yangjian.glb
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix

OUT_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "game-3d", "assets", "models", "boss", "yangjian.glb")
)
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_tex(name, c_light, c_dark, size=128, seed=1, freq=14.0):
    img = bpy.data.images.new(name, width=size, height=size)
    rng = random.Random(seed)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            n1 = math.sin(u * freq + math.sin(v * freq * 0.7)) * math.cos(v * freq + math.cos(u * freq * 0.8)) * 0.5 + 0.5
            n2 = math.sin(u * freq * 2.4 + v * freq * 1.8) * 0.5 + 0.5
            t = max(0.0, min(1.0, n1 * 0.65 + n2 * 0.25 + (rng.random() - 0.5) * 0.14))
            idx = (y * size + x) * 4
            px[idx] = c_dark[0] * (1 - t) + c_light[0] * t
            px[idx + 1] = c_dark[1] * (1 - t) + c_light[1] * t
            px[idx + 2] = c_dark[2] * (1 - t) + c_light[2] * t
            px[idx + 3] = 1.0
    img.pixels = px
    img.pack()
    return img


def make_mat(name, img, rough=0.45, metal=0.2, emit=None, emit_str=0.0):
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


def add_obj(name, bm, mat, loc=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.location = loc
    for p in obj.data.polygons:
        p.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    return obj


mat_silver = make_mat("YJ_SilverArmor", make_tex("YJ_Silver", (0.86, 0.90, 0.96), (0.52, 0.58, 0.68), seed=10), rough=0.28, metal=0.82)
mat_gold = make_mat("YJ_Gold", make_tex("YJ_GoldImg", (0.98, 0.80, 0.30), (0.68, 0.48, 0.14), seed=11), rough=0.24, metal=0.90)
mat_cape = make_mat("YJ_Cape", make_tex("YJ_CapeImg", (0.78, 0.14, 0.14), (0.42, 0.05, 0.07), seed=12), rough=0.68, metal=0.05)
mat_robe = make_mat("YJ_Robe", make_tex("YJ_RobeImg", (0.16, 0.22, 0.38), (0.08, 0.11, 0.22), seed=13), rough=0.62, metal=0.10)
mat_skin = make_mat("YJ_Skin", make_tex("YJ_SkinImg", (0.96, 0.80, 0.68), (0.86, 0.68, 0.56), seed=14), rough=0.58, metal=0.0)
mat_hair = make_mat("YJ_Hair", make_tex("YJ_HairImg", (0.12, 0.12, 0.16), (0.04, 0.04, 0.06), seed=15), rough=0.55, metal=0.05)
mat_eye = make_mat("YJ_ThirdEye", make_tex("YJ_EyeImg", (1.0, 0.92, 0.45), (0.95, 0.65, 0.15), seed=16), rough=0.15, metal=0.1, emit=(1.0, 0.82, 0.22), emit_str=3.2)
mat_blade = make_mat("YJ_Blade", make_tex("YJ_BladeImg", (0.85, 0.96, 1.0), (0.45, 0.72, 0.92), seed=17), rough=0.18, metal=0.88, emit=(0.35, 0.75, 1.0), emit_str=0.8)

# 1. Armored boots & legs
bm = bmesh.new()
for sx in (-0.22, 0.22):
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.14, radius2=0.11, depth=0.68, matrix=Matrix.Translation((sx, 0, 0.34)))
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.14, matrix=Matrix.Translation((sx, 0.06, 0.08)) @ Matrix.Diagonal((1.0, 1.35, 0.6, 1.0)))
add_obj("Legs", bm, mat_silver)

# 2. Battle skirt / inner celestial robe
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.46, radius2=0.30, depth=0.72, matrix=Matrix.Translation((0, 0, 0.82)))
add_obj("BattleSkirt", bm, mat_robe)

# 3. Torso silver armor + gold belt + chest medallion
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.30, radius2=0.40, depth=0.72, matrix=Matrix.Translation((0, 0, 1.48)))
add_obj("TorsoArmor", bm, mat_silver)

bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.33, radius2=0.33, depth=0.12, matrix=Matrix.Translation((0, 0, 1.15)))
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.14, matrix=Matrix.Translation((0, 0.34, 1.54)) @ Matrix.Diagonal((1.1, 0.45, 1.1, 1.0)))
# Winged shoulder pauldrons
for sx in (-1, 1):
    m = Matrix.Translation((sx * 0.48, 0, 1.78)) @ Matrix.Rotation(sx * 0.45, 4, "Y")
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.22, matrix=m @ Matrix.Diagonal((1.25, 0.95, 0.65, 1.0)))
add_obj("GoldTrim", bm, mat_gold)

# 4. Arms
bm = bmesh.new()
for sx in (-1, 1):
    m = Matrix.Translation((sx * 0.50, 0.08, 1.42)) @ Matrix.Rotation(sx * 0.25, 4, "Y")
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.10, radius2=0.12, depth=0.62, matrix=m)
add_obj("Arms", bm, mat_silver)

# 5. Flowing crimson war cape
bm = bmesh.new()
bmesh.ops.create_cone(
    bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.64, radius2=0.34, depth=1.55,
    matrix=Matrix.Translation((0, -0.34, 1.05)) @ Matrix.Rotation(0.18, 4, "X") @ Matrix.Diagonal((1.0, 0.24, 1.0, 1.0))
)
add_obj("WarCape", bm, mat_cape)

# 6. Head, hair, celestial crown, and glowing Third Eye (天眼)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.28, matrix=Matrix.Translation((0, 0, 2.08)))
add_obj("Head", bm, mat_skin)

bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.30, matrix=Matrix.Translation((0, -0.05, 2.14)) @ Matrix.Diagonal((1.02, 1.05, 0.95, 1.0)))
add_obj("Hair", bm, mat_hair)

# Phoenix-wing golden crown
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.24, radius2=0.16, depth=0.24, matrix=Matrix.Translation((0, -0.02, 2.40)))
for sx in (-1, 1):
    m = Matrix.Translation((sx * 0.28, -0.04, 2.48)) @ Matrix.Rotation(sx * -0.55, 4, "Y")
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.06, radius2=0.01, depth=0.58, matrix=m)
add_obj("Crown", bm, mat_gold)

# Glowing Third Eye on forehead (+Y is forward in Blender -> +Z in glTF? Wait: let's place face toward +Y, Three.js glTF exporter converts +Y->-Z or +Z, so we align Cape at -Y and Face/Eye at +Y)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.055, matrix=Matrix.Translation((0, 0.26, 2.16)) @ Matrix.Diagonal((0.55, 0.45, 1.35, 1.0)))
add_obj("ThirdEye", bm, mat_eye)

# 7. Three-Pointed Double-Edged Halberd (三尖两刃刀) as separate object "Weapon" for attack animation
bm = bmesh.new()
# Shaft
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.032, radius2=0.032, depth=2.6, matrix=Matrix.Translation((0, 0, 0.4)))
add_obj("WeaponShaft", bm, mat_gold, loc=(0.66, 0.24, 1.15))

bm = bmesh.new()
# Center spearhead + 2 curved side blades
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=4, radius1=0.11, radius2=0.01, depth=0.72, matrix=Matrix.Translation((0, 0, 2.02)) @ Matrix.Diagonal((1.0, 0.35, 1.0, 1.0)))
for sx in (-1, 1):
    m = Matrix.Translation((sx * 0.16, 0, 1.84)) @ Matrix.Rotation(sx * 0.35, 4, "Y")
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=4, radius1=0.075, radius2=0.01, depth=0.46, matrix=m @ Matrix.Diagonal((1.0, 0.32, 1.0, 1.0)))
add_obj("WeaponBlade", bm, mat_blade, loc=(0.66, 0.24, 1.15))

bpy.ops.export_scene.gltf(
    filepath=OUT_PATH,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_materials="EXPORT",
)
print("Exported Yang Jian BOSS to:", OUT_PATH)
