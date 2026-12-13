"""
在 Blender 中构建曹国舅（官仙）T-pose 3D 模型并导出 art/models-src/caoguojiu-src.glb，
随后可由 rig_from_lv.py 借用吕洞宾骨架自动绑骨与绑定动作。
"""
import bpy
import math
import os
import sys
from mathutils import Euler

argv = sys.argv
OUT = argv[argv.index("--") + 1] if "--" in argv else os.path.join(os.getcwd(), "art/models-src/caoguojiu-src.glb")
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, col, rough=0.72, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*col, 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


m_robe = mat("CaoRobe", (0.56, 0.14, 0.16), 0.76)
m_inner = mat("CaoInner", (0.94, 0.90, 0.82), 0.80)
m_sash = mat("CaoSash", (0.20, 0.10, 0.12), 0.65)
m_gold = mat("CaoGold", (0.86, 0.70, 0.28), 0.32, 0.65)
m_skin = mat("CaoSkin", (0.90, 0.74, 0.60), 0.58)
m_hair = mat("CaoHair", (0.09, 0.09, 0.11), 0.52)
m_jade = mat("CaoJade", (0.56, 0.86, 0.72), 0.25, 0.1)
m_shoe = mat("CaoShoe", (0.12, 0.11, 0.13), 0.78)


def part(name, kind, loc, rot=(0, 0, 0), scale=(1, 1, 1), m=m_robe, sub=1, **kw):
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=kw.get("seg", 18), ring_count=kw.get("rings", 12), radius=1.0, location=loc)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get("seg", 16), radius=1.0, depth=1.0, location=loc)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=kw.get("seg", 14), radius1=1.0, radius2=kw.get("r2", 0.0), depth=1.0, location=loc)
    elif kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = Euler(rot, "XYZ")
    o.scale = scale
    o.data.materials.append(m)
    if sub > 0:
        mod = o.modifiers.new("Sub", "SUBSURF")
        mod.levels = sub
        mod.render_levels = sub
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


objs = []
# Total height ~ 1.0, facing -Y (Blender front = -Y -> glTF +Z)
# Feet & Legs (z = 0 .. 0.45)
for s in (-1, 1):
    objs.append(part(f"shoe_{s}", "sphere", (s * 0.075, -0.025, 0.032), scale=(0.044, 0.072, 0.032), m=m_shoe, sub=1))
    objs.append(part(f"sole_{s}", "cyl", (s * 0.075, -0.02, 0.008), scale=(0.045, 0.072, 0.016), m=m_inner, sub=0))
    objs.append(part(f"leg_{s}", "cyl", (s * 0.072, 0.0, 0.24), scale=(0.052, 0.054, 0.40), m=m_inner, sub=1))

# Robe skirt (dignified slightly plump court robe, z = 0.12 .. 0.56)
objs.append(part("skirt", "cone", (0, 0, 0.34), scale=(0.185, 0.145, 0.46), r2=0.68, m=m_robe, sub=1))
objs.append(part("skirt_hem", "cyl", (0, 0, 0.125), scale=(0.186, 0.146, 0.025), m=m_gold, sub=0))

# Torso + court chest badge (补子) + jade belt (玉带)
objs.append(part("torso", "sphere", (0, 0, 0.65), scale=(0.145, 0.112, 0.175), m=m_robe, sub=1))
objs.append(part("badge_f", "cube", (0, -0.105, 0.69), scale=(0.095, 0.016, 0.095), m=m_gold, sub=1))
objs.append(part("badge_b", "cube", (0, 0.105, 0.69), scale=(0.095, 0.016, 0.095), m=m_gold, sub=1))
objs.append(part("belt", "cyl", (0, 0, 0.54), scale=(0.138, 0.108, 0.042), m=m_sash, sub=1))
objs.append(part("buckle", "cube", (0, -0.112, 0.54), scale=(0.052, 0.018, 0.038), m=m_gold, sub=1))
# Jade clappers (玉板) tucked at right waist
objs.append(part("tablet1", "cube", (-0.135, -0.02, 0.49), rot=(0.1, 0.2, 0.15), scale=(0.016, 0.036, 0.14), m=m_jade, sub=0))
objs.append(part("tablet2", "cube", (-0.146, -0.01, 0.49), rot=(0.1, 0.25, 0.15), scale=(0.014, 0.034, 0.135), m=m_jade, sub=0))
# Inner collar
objs.append(part("collar", "cyl", (0, 0, 0.805), scale=(0.058, 0.055, 0.04), m=m_inner, sub=1))

# T-pose Arms (extended along ±X at z ~ 0.775, span ~ 0.43)
for s in (-1, 1):
    objs.append(part(f"sh_{s}", "sphere", (s * 0.145, 0, 0.775), scale=(0.058, 0.054, 0.055), m=m_robe, sub=1))
    objs.append(part(f"arm_{s}", "cyl", (s * 0.26, 0, 0.775), rot=(0, math.pi / 2, 0), scale=(0.048, 0.048, 0.22), m=m_robe, sub=1))
    # Wide court sleeve drape
    objs.append(part(f"sleeve_{s}", "cone", (s * 0.29, 0.0, 0.715), rot=(0, s * math.radians(-12), 0), scale=(0.075, 0.055, 0.12), r2=0.45, m=m_robe, sub=1))
    objs.append(part(f"cuff_{s}", "cyl", (s * 0.365, 0, 0.775), rot=(0, math.pi / 2, 0), scale=(0.038, 0.038, 0.035), m=m_gold, sub=0))
    objs.append(part(f"hand_{s}", "sphere", (s * 0.415, 0, 0.775), scale=(0.038, 0.026, 0.022), m=m_skin, sub=1))

# Neck + Head + Facial Features + Short Beard
objs.append(part("neck", "cyl", (0, 0, 0.835), scale=(0.034, 0.034, 0.06), m=m_skin, sub=1))
objs.append(part("head", "sphere", (0, 0, 0.895), scale=(0.064, 0.068, 0.072), m=m_skin, sub=1))
for s in (-1, 1):
    objs.append(part(f"eye_{s}", "sphere", (s * 0.022, -0.062, 0.898), scale=(0.009, 0.005, 0.006), m=m_hair, sub=0, seg=10, rings=8))
    objs.append(part(f"brow_{s}", "cube", (s * 0.024, -0.063, 0.912), rot=(0, 0, s * 0.15), scale=(0.022, 0.006, 0.005), m=m_hair, sub=0))
    objs.append(part(f"ear_{s}", "sphere", (s * 0.062, 0, 0.895), scale=(0.012, 0.016, 0.022), m=m_skin, sub=0, seg=8, rings=6))
objs.append(part("mustache", "cube", (0, -0.066, 0.870), scale=(0.034, 0.008, 0.006), m=m_hair, sub=0))
objs.append(part("beard", "cone", (0, -0.056, 0.832), rot=(math.pi, 0, 0), scale=(0.022, 0.014, 0.055), m=m_hair, sub=1))

# Iconic Winged Official Hat (乌纱官帽)
objs.append(part("hat_base", "cyl", (0, 0.004, 0.955), scale=(0.064, 0.066, 0.068), m=m_hair, sub=1))
objs.append(part("hat_top", "sphere", (0, 0.016, 0.985), scale=(0.052, 0.054, 0.044), m=m_hair, sub=1))
objs.append(part("hat_gem", "cube", (0, -0.066, 0.948), scale=(0.022, 0.010, 0.022), m=m_gold, sub=0))
for s in (-1, 1):
    objs.append(part(f"wing_{s}", "cube", (s * 0.125, 0.012, 0.962), rot=(0, s * 0.06, 0), scale=(0.135, 0.008, 0.028), m=m_hair, sub=1))

bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
body = bpy.context.active_object
body.name = "CaoGuojiuBody"

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True)
print(f"[caoguojiu] Exported {OUT} ({os.path.getsize(OUT) // 1024} KB)", flush=True)
