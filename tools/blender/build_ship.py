"""
Build an ornate Xianxia Immortal Ship (八仙过海大仙舟) with embedded PBR textures.
Exports to game-3d/assets/models/landmarks/ship.glb
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix

OUT_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "game-3d", "assets", "models", "landmarks", "ship.glb")
)
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_tex(name, c_light, c_dark, size=128, seed=1, freq=12.0, stripes=False):
    img = bpy.data.images.new(name, width=size, height=size)
    rng = random.Random(seed)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            if stripes:
                n1 = math.sin(v * freq * 3.0) * 0.35 + 0.5 + math.sin(u * 10.0) * 0.1
            else:
                n1 = math.sin(u * freq + math.sin(v * freq * 0.7)) * math.cos(v * freq) * 0.5 + 0.5
            t = max(0.0, min(1.0, n1 * 0.78 + (rng.random() - 0.5) * 0.16))
            idx = (y * size + x) * 4
            px[idx] = c_dark[0] * (1 - t) + c_light[0] * t
            px[idx + 1] = c_dark[1] * (1 - t) + c_light[1] * t
            px[idx + 2] = c_dark[2] * (1 - t) + c_light[2] * t
            px[idx + 3] = 1.0
    img.pixels = px
    img.pack()
    return img


def make_mat(name, img, rough=0.55, metal=0.1, emit=None, emit_str=0.0):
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
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.5)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    return obj


mat_hull = make_mat("Ship_Hull", make_tex("ShipHullImg", (0.48, 0.28, 0.14), (0.24, 0.12, 0.06), seed=21, stripes=True), rough=0.68, metal=0.04)
mat_deck = make_mat("Ship_Deck", make_tex("ShipDeckImg", (0.66, 0.48, 0.28), (0.44, 0.30, 0.16), seed=22, stripes=True), rough=0.72, metal=0.02)
mat_red = make_mat("Ship_Red", make_tex("ShipRedImg", (0.76, 0.18, 0.14), (0.48, 0.08, 0.07), seed=23), rough=0.38, metal=0.08)
mat_gold = make_mat("Ship_Gold", make_tex("ShipGoldImg", (0.98, 0.80, 0.30), (0.68, 0.48, 0.14), seed=24), rough=0.25, metal=0.88)
mat_sail = make_mat("Ship_Sail", make_tex("ShipSailImg", (0.98, 0.92, 0.78), (0.86, 0.74, 0.54), seed=25, stripes=True), rough=0.76, metal=0.0)
mat_lantern = make_mat("Ship_Lantern", make_tex("ShipLantImg", (1.0, 0.88, 0.50), (0.95, 0.62, 0.20), seed=26), rough=0.25, metal=0.0, emit=(1.0, 0.78, 0.30), emit_str=2.6)

# 1. Curved Junk-style hull (along Y axis: +Y is bow, -Y is stern)
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0, matrix=Matrix.Translation((0, 0, 0.95)) @ Matrix.Diagonal((2.15, 5.4, 1.35, 1.0)))
# Flatten top above z=1.15 so deck is clean
for v in bm.verts:
    if v.co.z > 1.15:
        v.co.z = 1.15
    # Slight upward curve at bow/stern
    if abs(v.co.y) > 2.6:
        v.co.z += (abs(v.co.y) - 2.6) * 0.26
add_obj("Hull", bm, mat_hull)

# 2. Flat wooden deck
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=1.88, radius2=1.88, depth=0.14, matrix=Matrix.Translation((0, 0, 1.18)) @ Matrix.Diagonal((1.0, 2.35, 1.0, 1.0)))
add_obj("Deck", bm, mat_deck)

# 3. Red lacquer railings along sides + stern cabin
bm = bmesh.new()
for sx in (-1.75, 1.75):
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((sx, 0, 1.56)) @ Matrix.Diagonal((0.12, 6.8, 0.58, 1.0)))
# Stern gilded cabin
bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, -3.2, 2.05)) @ Matrix.Diagonal((2.6, 2.2, 1.6, 1.0)))
add_obj("CabinAndRails", bm, mat_red)

# Cabin roof + dragon-head prow + gold trims
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=4, radius1=2.1, radius2=0.4, depth=0.75, matrix=Matrix.Translation((0, -3.2, 3.15)) @ Matrix.Rotation(math.pi / 4, 4, "Z"))
# Dragon-head prow at +Y=5.2
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.35, radius2=0.14, depth=1.6, matrix=Matrix.Translation((0, 5.1, 2.2)) @ Matrix.Rotation(-0.65, 4, "X"))
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.36, matrix=Matrix.Translation((0, 5.65, 2.95)) @ Matrix.Diagonal((0.85, 1.35, 0.9, 1.0)))
add_obj("GoldOrnaments", bm, mat_gold)

# 4. Central Mast + Billowing Chinese Junk Sail
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.16, radius2=0.10, depth=7.2, matrix=Matrix.Translation((0, 0.6, 4.7)))
# Horizontal sail spars
for z in (2.6, 4.1, 5.6, 7.1):
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.055, radius2=0.055, depth=4.2, matrix=Matrix.Translation((0, 0.72, z)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
add_obj("MastAndSpars", bm, mat_hull)

bm = bmesh.new()
# Billowing sail mesh
bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0.85, 4.85)) @ Matrix.Diagonal((3.9, 0.14, 4.4, 1.0)))
for v in bm.verts:
    if abs(v.co.x) < 1.2:
        v.co.y += 0.35
add_obj("Sail", bm, mat_sail)

# 5. Glowing Bow & Stern Palace Lanterns
bm = bmesh.new()
for pos in [(0, 5.85, 2.45), (-1.45, -4.2, 2.95), (1.45, -4.2, 2.95)]:
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.26, matrix=Matrix.Translation(pos) @ Matrix.Diagonal((1.0, 1.0, 1.25, 1.0)))
add_obj("Lanterns", bm, mat_lantern)

bpy.ops.export_scene.gltf(
    filepath=OUT_PATH,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_materials="EXPORT",
)
print("Exported Immortal Ship to:", OUT_PATH)
