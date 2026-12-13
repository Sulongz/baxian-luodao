"""
在 Blender 中批量制作 6 种贴合「八仙落岛」国风动漫写实风格的经典动物（含骨骼与 Idle/Walk 动画）：
  - deer.glb   梅花鹿（桃林/林缘/密林）
  - fox.glb    灵狐（桃林/密林/山脚）
  - rabbit.glb 玉兔（林缘/桃林/海滩）
  - crane.glb  丹顶仙鹤（溪谷/水潭/竹海）
  - panda.glb  大熊猫（竹海/密林）
  - turtle.glb 大海龟（海滩/礁石岸）

用法：
  blender -b --factory-startup -P tools/blender/build_animals.py -- game-3d/assets/models/animals
"""
import bpy
import bmesh
import math
import os
import sys
import random
from mathutils import Vector, Euler

argv = sys.argv
OUT_DIR = argv[argv.index("--") + 1] if "--" in argv else os.path.join(os.getcwd(), "game-3d/assets/models/animals")
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_fur_tex(name, base_rgb, alt_rgb, kind="fur", size=256, seed=1):
    img = bpy.data.images.new(name, width=size, height=size)
    rng = random.Random(seed)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            u, v = x / size, y / size
            if kind == "fur":
                # 细密手绘毛发丝纹 + 柔和明暗层次
                streak = math.sin(v * 90.0 + math.sin(u * 24.0) * 2.5) * 0.5 + 0.5
                macro = math.sin(u * 12.5 + seed) * math.cos(v * 12.5) * 0.5 + 0.5
                grain = (rng.random() - 0.5) * 0.08
                k = max(0.0, min(1.0, streak * 0.45 + macro * 0.4 + 0.15 + grain))
                r = base_rgb[0] * (1 - k * 0.35) + alt_rgb[0] * (k * 0.35)
                g = base_rgb[1] * (1 - k * 0.35) + alt_rgb[1] * (k * 0.35)
                b = base_rgb[2] * (1 - k * 0.35) + alt_rgb[2] * (k * 0.35)
            elif kind == "shell":
                # 六边形龟甲鳞片纹 + 深色甲缝
                gx = (u * 5.0) % 1.0 - 0.5
                gy = (v * 5.0) % 1.0 - 0.5
                d = max(abs(gx), abs(gy) * 0.866 + abs(gx) * 0.5)
                seam = 1.0 if d > 0.42 else 0.0
                ring = math.sin(d * 24.0) * 0.08
                r = (alt_rgb[0] if seam else base_rgb[0] + ring)
                g = (alt_rgb[1] if seam else base_rgb[1] + ring)
                b = (alt_rgb[2] if seam else base_rgb[2] + ring)
            elif kind == "feather":
                barb = math.sin(u * 80.0 + v * 40.0) * 0.5 + 0.5
                layer = math.sin(v * 32.0) * 0.5 + 0.5
                k = barb * 0.25 + layer * 0.25
                r = base_rgb[0] * (1 - k * 0.16) + alt_rgb[0] * (k * 0.16)
                g = base_rgb[1] * (1 - k * 0.16) + alt_rgb[1] * (k * 0.16)
                b = base_rgb[2] * (1 - k * 0.16) + alt_rgb[2] * (k * 0.16)
            else:
                r, g, b = base_rgb
            idx = (y * size + x) * 4
            px[idx] = max(0.0, min(1.0, r))
            px[idx + 1] = max(0.0, min(1.0, g))
            px[idx + 2] = max(0.0, min(1.0, b))
            px[idx + 3] = 1.0
    img.pixels = px
    img.pack()
    return img


def make_mat(name, color, roughness=0.68, metallic=0.0, emission=None, emission_strength=0.0, tex_kind=None, alt_color=None, seed=1):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if tex_kind is not None:
        alt = alt_color if alt_color is not None else tuple(min(1.0, c * 1.28) for c in color)
        img = make_fur_tex(name + "_Tex", color, alt, kind=tex_kind, size=256, seed=seed)
        tx = nt.nodes.new("ShaderNodeTexImage")
        tx.image = img
        nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def add_part(name, prim, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), mat=None, subsurf=1, smooth=True, **kw):
    if prim == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=kw.get("seg", 16), ring_count=kw.get("rings", 10), radius=kw.get("r", 1.0), location=loc)
    elif prim == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get("seg", 12), radius=kw.get("r", 1.0), depth=kw.get("d", 1.0), location=loc)
    elif prim == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=kw.get("seg", 12), radius1=kw.get("r1", 1.0), radius2=kw.get("r2", 0.0), depth=kw.get("d", 1.0), location=loc)
    elif prim == "cube":
        bpy.ops.mesh.primitive_cube_add(size=kw.get("size", 1.0), location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.scale = scale
    if mat is not None:
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        bpy.ops.object.shade_smooth()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def add_eye_pair(y_pos, z_pos, x_off, r, mat_dark, mat_hi, bone_name, parts):
    for s in (-1, 1):
        e = add_part(f"eye_{s}", "sphere", loc=(s * x_off, y_pos, z_pos), scale=(r * 0.85, r * 0.75, r), mat=mat_dark, subsurf=0, seg=10, rings=8)
        parts.append((e, bone_name))
        h = add_part(f"eyehi_{s}", "sphere", loc=(s * (x_off + r * 0.25), y_pos + r * 0.62, z_pos + r * 0.28), scale=(r * 0.3, r * 0.22, r * 0.3), mat=mat_hi, subsurf=0, seg=8, rings=6)
        parts.append((h, bone_name))


def join_and_skin(parts, bones_def, animations, out_path):
    """
    parts: list of (mesh_obj, bone_name)
    bones_def: list of (name, parent_name_or_None, head_xyz, tail_xyz)
    animations: dict of action_name -> (frame_end, keyframes_list)
      where keyframes_list is list of (bone_name, frame, rot_euler_deg, loc_xyz_or_None)
    """
    # Create armature
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb_map = {}
    for bname, parent, head, tail in bones_def:
        eb = arm_data.edit_bones.new(bname)
        eb.head = Vector(head)
        eb.tail = Vector(tail)
        if parent and parent in eb_map:
            eb.parent = eb_map[parent]
            eb.use_connect = False
        eb_map[bname] = eb
    bpy.ops.object.mode_set(mode="OBJECT")

    # Assign each part to its vertex group before joining
    meshes = []
    for obj, bname in parts:
        vg = obj.vertex_groups.new(name=bname)
        idxs = list(range(len(obj.data.vertices)))
        vg.add(idxs, 1.0, "REPLACE")
        meshes.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = "AnimalMesh"
    # 自动立方体 UV 投影，让手绘毛发/羽毛/龟甲贴图均匀贴合全身
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=0.8)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Normalize so feet touch Z=0 and model faces +Y in Blender (which exports to +Z or -Z; we rotate so it faces +Y -> +Z in glTF? Wait: in Blender glTF export +Y Up, Blender -Y is glTF +Z! Let's check!)
    # Let's rotate the whole rig by 180 deg around Z if built facing +Y so that in glTF (+Z forward) it faces +Z cleanly!
    # Actually, let's build all animals facing -Y in Blender OR rotate armature + mesh by pi around Z before exporting!
    # Wait: rotating in glTF: Blender (X, Y, Z) -> glTF (X, Z, -Y). So Blender -Y maps to glTF +Z!
    # If we build facing +Y in Blender, rotating root by Z=180 deg makes it face -Y in Blender = +Z in Three.js!
    body.parent = arm
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = arm

    # Create actions
    arm.animation_data_create()
    for act_name, (f_end, kfs) in animations.items():
        act = bpy.data.actions.new(name=act_name)
        act.use_fake_user = True
        arm.animation_data.action = act
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="POSE")
        for pb in arm.pose.bones:
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)
        for bname, frame, rot_deg, loc in kfs:
            pb = arm.pose.bones.get(bname)
            if not pb:
                continue
            pb.rotation_euler = tuple(math.radians(a) for a in rot_deg)
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
            if loc is not None:
                pb.location = loc
                pb.keyframe_insert(data_path="location", frame=frame)
        # Make interpolation smooth
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
        bpy.ops.object.mode_set(mode="OBJECT")
        # Push to NLA track so glTF exports all actions
        track = arm.animation_data.nla_tracks.new()
        track.name = act_name
        strip = track.strips.new(act_name, 1, act)
        strip.action_frame_end = f_end
    arm.animation_data.action = None

    # Orient facing -Y in Blender so it faces +Z in Three.js
    arm.rotation_euler = (0, 0, math.pi)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = arm

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_nla_strips=True,
        export_image_format="JPEG",
        export_image_quality=88,
        export_apply=False,
    )
    print(f"[animals] Exported {out_path} ({os.path.getsize(out_path) // 1024} KB)", flush=True)


# ==============================================================================
# 1. 梅花鹿 (Sika Deer) - graceful, anime-xianxia proportions, antlers + spots
# ==============================================================================
def build_deer():
    reset_scene()
    m_fur = make_mat("DeerFur", (0.62, 0.36, 0.17), roughness=0.78, tex_kind="fur", alt_color=(0.82, 0.56, 0.32), seed=11)
    m_belly = make_mat("DeerBelly", (0.92, 0.86, 0.74), roughness=0.82, tex_kind="fur", alt_color=(0.98, 0.94, 0.86), seed=12)
    m_spot = make_mat("DeerSpot", (0.96, 0.92, 0.84), roughness=0.7)
    m_hoof = make_mat("DeerHoof", (0.18, 0.14, 0.12), roughness=0.45)
    m_antler = make_mat("DeerAntler", (0.82, 0.72, 0.54), roughness=0.55)
    m_eye = make_mat("EyeDark", (0.05, 0.04, 0.05), roughness=0.12)
    m_hi = make_mat("EyeHi", (1.0, 1.0, 1.0), roughness=0.1, emission=(1, 1, 1), emission_strength=0.8)

    parts = []
    # Torso + chest + rump
    parts.append((add_part("torso", "sphere", (0, 0.0, 0.82), scale=(0.24, 0.52, 0.27), mat=m_fur, subsurf=1), "body"))
    parts.append((add_part("belly", "sphere", (0, 0.02, 0.72), scale=(0.19, 0.42, 0.17), mat=m_belly, subsurf=1), "body"))
    parts.append((add_part("chest", "sphere", (0, 0.34, 0.86), scale=(0.21, 0.22, 0.24), mat=m_fur, subsurf=1), "body"))
    # White sika spots along back & flanks
    spot_coords = [
        (0.19, 0.16, 0.92), (-0.19, 0.16, 0.92),
        (0.22, 0.0, 0.90), (-0.22, 0.0, 0.90),
        (0.20, -0.18, 0.92), (-0.20, -0.18, 0.92),
        (0.15, -0.32, 0.96), (-0.15, -0.32, 0.96),
        (0.13, 0.08, 1.02), (-0.13, 0.08, 1.02),
    ]
    for i, sc in enumerate(spot_coords):
        parts.append((add_part(f"spot_{i}", "sphere", sc, scale=(0.04, 0.055, 0.032), mat=m_spot, subsurf=0, seg=8, rings=6), "body"))

    # Tail
    parts.append((add_part("tail", "cone", (0, -0.52, 0.88), rot=(math.radians(-65), 0, 0), scale=(0.06, 0.06, 0.18), mat=m_belly, subsurf=1), "tail"))

    # Neck & Head
    parts.append((add_part("neck", "cyl", (0, 0.44, 1.12), rot=(math.radians(-22), 0, 0), scale=(0.11, 0.12, 0.52), mat=m_fur, subsurf=1), "neck"))
    parts.append((add_part("neck_front", "sphere", (0, 0.49, 1.08), scale=(0.08, 0.09, 0.24), mat=m_belly, subsurf=1), "neck"))
    parts.append((add_part("head", "sphere", (0, 0.57, 1.38), scale=(0.125, 0.18, 0.13), mat=m_fur, subsurf=1), "head"))
    parts.append((add_part("snout", "sphere", (0, 0.72, 1.33), scale=(0.075, 0.13, 0.072), mat=m_fur, subsurf=1), "head"))
    parts.append((add_part("nose", "sphere", (0, 0.84, 1.34), scale=(0.036, 0.028, 0.026), mat=m_hoof, subsurf=0, seg=8, rings=6), "head"))
    add_eye_pair(0.65, 1.40, 0.098, 0.028, m_eye, m_hi, "head", parts)

    # Ears + Branching Antlers
    for s in (-1, 1):
        parts.append((add_part(f"ear_{s}", "cone", (s * 0.12, 0.50, 1.49), rot=(math.radians(-25), s * math.radians(-42), 0), scale=(0.055, 0.03, 0.16), mat=m_fur, subsurf=1), "head"))
        parts.append((add_part(f"earin_{s}", "cone", (s * 0.12, 0.52, 1.49), rot=(math.radians(-25), s * math.radians(-42), 0), scale=(0.035, 0.015, 0.12), mat=m_belly, subsurf=0), "head"))
        # Antler main beam + 2 tines
        parts.append((add_part(f"ant1_{s}", "cyl", (s * 0.08, 0.53, 1.62), rot=(math.radians(-18), s * math.radians(-26), 0), scale=(0.016, 0.016, 0.34), mat=m_antler, subsurf=0, seg=8), "head"))
        parts.append((add_part(f"ant2_{s}", "cyl", (s * 0.15, 0.58, 1.72), rot=(math.radians(32), s * math.radians(-35), 0), scale=(0.012, 0.012, 0.18), mat=m_antler, subsurf=0, seg=8), "head"))
        parts.append((add_part(f"ant3_{s}", "cyl", (s * 0.19, 0.49, 1.80), rot=(math.radians(-28), s * math.radians(-15), 0), scale=(0.011, 0.011, 0.16), mat=m_antler, subsurf=0, seg=8), "head"))

    # 4 Slender Legs
    leg_defs = [
        ("leg_fl", (0.14, 0.31, 0.72)),
        ("leg_fr", (-0.14, 0.31, 0.72)),
        ("leg_bl", (0.15, -0.32, 0.74)),
        ("leg_br", (-0.15, -0.32, 0.74)),
    ]
    for lname, (lx, ly, lz) in leg_defs:
        parts.append((add_part(f"{lname}_up", "cyl", (lx, ly, lz - 0.16), scale=(0.058, 0.068, 0.36), mat=m_fur, subsurf=1), lname))
        parts.append((add_part(f"{lname}_lo", "cyl", (lx, ly, 0.22), scale=(0.036, 0.04, 0.38), mat=m_fur, subsurf=1), lname))
        parts.append((add_part(f"{lname}_hf", "cyl", (lx, ly + 0.01, 0.04), scale=(0.04, 0.05, 0.08), mat=m_hoof, subsurf=0, seg=8), lname))

    bones = [
        ("body", None, (0, 0, 0.82), (0, 0.3, 0.82)),
        ("neck", "body", (0, 0.38, 0.92), (0, 0.52, 1.32)),
        ("head", "neck", (0, 0.52, 1.32), (0, 0.78, 1.36)),
        ("tail", "body", (0, -0.48, 0.86), (0, -0.64, 0.94)),
        ("leg_fl", "body", (0.14, 0.31, 0.72), (0.14, 0.31, 0.05)),
        ("leg_fr", "body", (-0.14, 0.31, 0.72), (-0.14, 0.31, 0.05)),
        ("leg_bl", "body", (0.15, -0.32, 0.74), (0.15, -0.32, 0.05)),
        ("leg_br", "body", (-0.15, -0.32, 0.74), (-0.15, -0.32, 0.05)),
    ]
    anims = {
        "Idle": (40, [
            ("body", 1, (0, 0, 0), (0, 0, 0)),
            ("body", 20, (1.5, 0, 0), (0, 0, -0.015)),
            ("body", 40, (0, 0, 0), (0, 0, 0)),
            ("neck", 1, (0, 0, 0), None),
            ("neck", 16, (10, 0, 8), None),
            ("neck", 30, (4, 0, -8), None),
            ("neck", 40, (0, 0, 0), None),
            ("tail", 1, (0, 0, 0), None),
            ("tail", 20, (8, 0, 12), None),
            ("tail", 40, (0, 0, 0), None),
        ]),
        "Walk": (24, [
            ("body", 1, (0, 0, 0), (0, 0, 0.0)),
            ("body", 7, (2, 0, 0), (0, 0, 0.035)),
            ("body", 13, (0, 0, 0), (0, 0, 0.0)),
            ("body", 19, (-2, 0, 0), (0, 0, 0.035)),
            ("body", 24, (0, 0, 0), (0, 0, 0.0)),
            ("neck", 1, (4, 0, 0), None),
            ("neck", 13, (-4, 0, 0), None),
            ("neck", 24, (4, 0, 0), None),
            ("leg_fl", 1, (24, 0, 0), None), ("leg_fl", 13, (-24, 0, 0), None), ("leg_fl", 24, (24, 0, 0), None),
            ("leg_br", 1, (22, 0, 0), None), ("leg_br", 13, (-22, 0, 0), None), ("leg_br", 24, (22, 0, 0), None),
            ("leg_fr", 1, (-24, 0, 0), None), ("leg_fr", 13, (24, 0, 0), None), ("leg_fr", 24, (-24, 0, 0), None),
            ("leg_bl", 1, (-22, 0, 0), None), ("leg_bl", 13, (22, 0, 0), None), ("leg_bl", 24, (-22, 0, 0), None),
        ]),
    }
    join_and_skin(parts, bones, anims, os.path.join(OUT_DIR, "deer.glb"))


# ==============================================================================
# 2. 灵狐 / 赤狐 (Spirit Fox)
# ==============================================================================
def build_fox():
    reset_scene()
    m_fur = make_mat("FoxFur", (0.82, 0.32, 0.11), roughness=0.76, tex_kind="fur", alt_color=(0.96, 0.52, 0.22), seed=21)
    m_white = make_mat("FoxWhite", (0.95, 0.91, 0.84), roughness=0.80, tex_kind="fur", alt_color=(1.0, 0.98, 0.94), seed=22)
    m_dark = make_mat("FoxDark", (0.14, 0.10, 0.09), roughness=0.55)
    m_eye = make_mat("EyeAmber", (0.08, 0.05, 0.03), roughness=0.12)
    m_hi = make_mat("EyeHi", (1.0, 1.0, 1.0), roughness=0.1, emission=(1, 1, 1), emission_strength=0.9)

    parts = []
    parts.append((add_part("torso", "sphere", (0, 0.0, 0.40), scale=(0.16, 0.34, 0.17), mat=m_fur, subsurf=1), "body"))
    parts.append((add_part("chest_w", "sphere", (0, 0.23, 0.38), scale=(0.13, 0.14, 0.14), mat=m_white, subsurf=1), "body"))
    parts.append((add_part("neck", "cyl", (0, 0.29, 0.50), rot=(math.radians(-26), 0, 0), scale=(0.095, 0.095, 0.18), mat=m_fur, subsurf=1), "head"))
    parts.append((add_part("head", "sphere", (0, 0.37, 0.60), scale=(0.135, 0.15, 0.12), mat=m_fur, subsurf=1), "head"))
    parts.append((add_part("cheek", "sphere", (0, 0.40, 0.56), scale=(0.125, 0.12, 0.08), mat=m_white, subsurf=1), "head"))
    parts.append((add_part("snout", "cone", (0, 0.53, 0.57), rot=(math.radians(95), 0, 0), scale=(0.068, 0.06, 0.16), mat=m_fur, subsurf=1), "head"))
    parts.append((add_part("nose", "sphere", (0, 0.61, 0.56), scale=(0.024, 0.022, 0.02), mat=m_dark, subsurf=0, seg=8, rings=6), "head"))
    add_eye_pair(0.46, 0.63, 0.078, 0.025, m_eye, m_hi, "head", parts)
    for s in (-1, 1):
        parts.append((add_part(f"ear_{s}", "cone", (s * 0.09, 0.33, 0.74), rot=(math.radians(-10), s * math.radians(-18), 0), scale=(0.055, 0.035, 0.16), mat=m_fur, subsurf=1), "head"))
        parts.append((add_part(f"eartip_{s}", "cone", (s * 0.105, 0.32, 0.80), rot=(math.radians(-10), s * math.radians(-18), 0), scale=(0.032, 0.022, 0.07), mat=m_dark, subsurf=0), "head"))
        parts.append((add_part(f"earin_{s}", "cone", (s * 0.088, 0.35, 0.73), rot=(math.radians(-10), s * math.radians(-18), 0), scale=(0.03, 0.015, 0.10), mat=m_white, subsurf=0), "head"))

    # Fluffy big fox tail with white tip
    parts.append((add_part("tail1", "sphere", (0, -0.45, 0.46), rot=(math.radians(24), 0, 0), scale=(0.11, 0.25, 0.11), mat=m_fur, subsurf=1), "tail"))
    parts.append((add_part("tail2", "sphere", (0, -0.66, 0.54), rot=(math.radians(28), 0, 0), scale=(0.095, 0.16, 0.095), mat=m_white, subsurf=1), "tail"))

    for lname, (lx, ly) in [("leg_fl", (0.095, 0.20)), ("leg_fr", (-0.095, 0.20)), ("leg_bl", (0.10, -0.21)), ("leg_br", (-0.10, -0.21))]:
        parts.append((add_part(f"{lname}_up", "cyl", (lx, ly, 0.26), scale=(0.045, 0.05, 0.20), mat=m_fur, subsurf=1), lname))
        parts.append((add_part(f"{lname}_lo", "cyl", (lx, ly, 0.09), scale=(0.032, 0.035, 0.18), mat=m_dark, subsurf=1), lname))

    bones = [
        ("body", None, (0, 0, 0.40), (0, 0.22, 0.40)),
        ("head", "body", (0, 0.28, 0.48), (0, 0.55, 0.60)),
        ("tail", "body", (0, -0.32, 0.42), (0, -0.72, 0.56)),
        ("leg_fl", "body", (0.095, 0.20, 0.34), (0.095, 0.20, 0.02)),
        ("leg_fr", "body", (-0.095, 0.20, 0.34), (-0.095, 0.20, 0.02)),
        ("leg_bl", "body", (0.10, -0.21, 0.34), (0.10, -0.21, 0.02)),
        ("leg_br", "body", (-0.10, -0.21, 0.34), (-0.10, -0.21, 0.02)),
    ]
    anims = {
        "Idle": (36, [
            ("body", 1, (0, 0, 0), (0, 0, 0)), ("body", 18, (0, 0, 0), (0, 0, -0.01)), ("body", 36, (0, 0, 0), (0, 0, 0)),
            ("head", 1, (0, 0, 0), None), ("head", 14, (5, 0, 12), None), ("head", 28, (-3, 0, -10), None), ("head", 36, (0, 0, 0), None),
            ("tail", 1, (0, 0, -14), None), ("tail", 18, (6, 0, 14), None), ("tail", 36, (0, 0, -14), None),
        ]),
        "Walk": (20, [
            ("body", 1, (0, 0, 0), (0, 0, 0)), ("body", 6, (3, 0, 0), (0, 0, 0.03)), ("body", 11, (0, 0, 0), (0, 0, 0)), ("body", 16, (-3, 0, 0), (0, 0, 0.03)), ("body", 20, (0, 0, 0), (0, 0, 0)),
            ("tail", 1, (0, 0, 10), None), ("tail", 11, (0, 0, -10), None), ("tail", 20, (0, 0, 10), None),
            ("leg_fl", 1, (28, 0, 0), None), ("leg_fl", 11, (-28, 0, 0), None), ("leg_fl", 20, (28, 0, 0), None),
            ("leg_br", 1, (26, 0, 0), None), ("leg_br", 11, (-26, 0, 0), None), ("leg_br", 20, (26, 0, 0), None),
            ("leg_fr", 1, (-28, 0, 0), None), ("leg_fr", 11, (28, 0, 0), None), ("leg_fr", 20, (-28, 0, 0), None),
            ("leg_bl", 1, (-26, 0, 0), None), ("leg_bl", 11, (26, 0, 0), None), ("leg_bl", 20, (-26, 0, 0), None),
        ]),
    }
    join_and_skin(parts, bones, anims, os.path.join(OUT_DIR, "fox.glb"))


# ==============================================================================
# 3. 玉兔 (Jade Rabbit)
# ==============================================================================
def build_rabbit():
    reset_scene()
    m_fur = make_mat("RabFur", (0.94, 0.91, 0.86), roughness=0.82, tex_kind="fur", alt_color=(1.0, 0.98, 0.95), seed=31)
    m_pink = make_mat("RabPink", (0.94, 0.66, 0.70), roughness=0.6)
    m_eye = make_mat("RabEye", (0.28, 0.05, 0.06), roughness=0.12)
    m_hi = make_mat("EyeHi", (1.0, 1.0, 1.0), roughness=0.1, emission=(1, 1, 1), emission_strength=0.9)

    parts = []
    parts.append((add_part("body", "sphere", (0, -0.02, 0.21), scale=(0.16, 0.22, 0.17), mat=m_fur, subsurf=1), "body"))
    parts.append((add_part("tail", "sphere", (0, -0.24, 0.20), scale=(0.075, 0.075, 0.075), mat=m_fur, subsurf=1), "body"))
    parts.append((add_part("head", "sphere", (0, 0.17, 0.35), scale=(0.12, 0.135, 0.115), mat=m_fur, subsurf=1), "head"))
    parts.append((add_part("nose", "sphere", (0, 0.30, 0.34), scale=(0.022, 0.018, 0.018), mat=m_pink, subsurf=0, seg=8, rings=6), "head"))
    add_eye_pair(0.25, 0.38, 0.078, 0.024, m_eye, m_hi, "head", parts)
    for s in (-1, 1):
        parts.append((add_part(f"ear_{s}", "sphere", (s * 0.055, 0.14, 0.56), rot=(math.radians(-14), s * math.radians(-12), 0), scale=(0.038, 0.025, 0.16), mat=m_fur, subsurf=1), f"ear_{'l' if s > 0 else 'r'}"))
        parts.append((add_part(f"earin_{s}", "sphere", (s * 0.055, 0.155, 0.55), rot=(math.radians(-14), s * math.radians(-12), 0), scale=(0.022, 0.012, 0.12), mat=m_pink, subsurf=0), f"ear_{'l' if s > 0 else 'r'}"))
        parts.append((add_part(f"paw_f_{s}", "sphere", (s * 0.08, 0.14, 0.06), scale=(0.042, 0.07, 0.048), mat=m_fur, subsurf=1), "body"))
        parts.append((add_part(f"paw_b_{s}", "sphere", (s * 0.11, -0.10, 0.08), scale=(0.065, 0.12, 0.075), mat=m_fur, subsurf=1), "hind"))

    bones = [
        ("body", None, (0, 0, 0.18), (0, 0.15, 0.18)),
        ("head", "body", (0, 0.14, 0.30), (0, 0.28, 0.36)),
        ("ear_l", "head", (0.05, 0.14, 0.43), (0.07, 0.10, 0.70)),
        ("ear_r", "head", (-0.05, 0.14, 0.43), (-0.07, 0.10, 0.70)),
        ("hind", "body", (0, -0.10, 0.12), (0, -0.22, 0.05)),
    ]
    anims = {
        "Idle": (32, [
            ("body", 1, (0, 0, 0), (0, 0, 0)), ("body", 16, (0, 0, 0), (0, 0, 0.015)), ("body", 32, (0, 0, 0), (0, 0, 0)),
            ("head", 1, (0, 0, 0), None), ("head", 12, (8, 0, 6), None), ("head", 24, (-4, 0, -6), None), ("head", 32, (0, 0, 0), None),
            ("ear_l", 1, (0, 0, 0), None), ("ear_l", 16, (-12, 6, 0), None), ("ear_l", 32, (0, 0, 0), None),
            ("ear_r", 1, (0, 0, 0), None), ("ear_r", 16, (-8, -10, 0), None), ("ear_r", 32, (0, 0, 0), None),
        ]),
        "Walk": (18, [
            ("body", 1, (10, 0, 0), (0, 0, 0.0)),
            ("body", 9, (-12, 0, 0), (0, 0, 0.18)),
            ("body", 18, (10, 0, 0), (0, 0, 0.0)),
            ("hind", 1, (-18, 0, 0), None), ("hind", 9, (25, 0, 0), None), ("hind", 18, (-18, 0, 0), None),
            ("ear_l", 1, (0, 0, 0), None), ("ear_l", 9, (-22, 0, 0), None), ("ear_l", 18, (0, 0, 0), None),
            ("ear_r", 1, (0, 0, 0), None), ("ear_r", 9, (-22, 0, 0), None), ("ear_r", 18, (0, 0, 0), None),
        ]),
    }
    join_and_skin(parts, bones, anims, os.path.join(OUT_DIR, "rabbit.glb"))


# ==============================================================================
# 4. 丹顶仙鹤 (Red-Crowned Crane)
# ==============================================================================
def build_crane():
    reset_scene()
    m_white = make_mat("CraneWhite", (0.95, 0.95, 0.93), roughness=0.70, tex_kind="feather", alt_color=(0.82, 0.86, 0.90), seed=41)
    m_black = make_mat("CraneBlack", (0.10, 0.11, 0.13), roughness=0.60, tex_kind="feather", alt_color=(0.20, 0.22, 0.26), seed=42)
    m_red = make_mat("CraneCrown", (0.86, 0.14, 0.12), roughness=0.45)
    m_beak = make_mat("CraneBeak", (0.82, 0.68, 0.28), roughness=0.4)
    m_eye = make_mat("EyeDark", (0.04, 0.04, 0.05), roughness=0.1)
    m_hi = make_mat("EyeHi", (1.0, 1.0, 1.0), roughness=0.1, emission=(1, 1, 1), emission_strength=0.9)

    parts = []
    # Graceful oval body + black bustle tail feathers
    parts.append((add_part("torso", "sphere", (0, 0.0, 0.96), rot=(math.radians(-14), 0, 0), scale=(0.20, 0.36, 0.21), mat=m_white, subsurf=1), "body"))
    parts.append((add_part("bustle", "sphere", (0, -0.34, 0.92), rot=(math.radians(24), 0, 0), scale=(0.15, 0.22, 0.14), mat=m_black, subsurf=1), "body"))

    # Wings (left & right)
    for s in (-1, 1):
        wname = "wing_l" if s > 0 else "wing_r"
        parts.append((add_part(f"wing_w_{s}", "sphere", (s * 0.21, -0.02, 0.98), rot=(math.radians(-10), s * math.radians(12), 0), scale=(0.055, 0.32, 0.16), mat=m_white, subsurf=1), wname))
        parts.append((add_part(f"wing_b_{s}", "sphere", (s * 0.21, -0.24, 0.92), rot=(math.radians(-15), s * math.radians(12), 0), scale=(0.045, 0.18, 0.12), mat=m_black, subsurf=1), wname))

    # Slender S-curved neck + head + crimson crown + golden beak
    parts.append((add_part("neck1", "cyl", (0, 0.28, 1.24), rot=(math.radians(-18), 0, 0), scale=(0.055, 0.06, 0.42), mat=m_black, subsurf=1), "neck"))
    parts.append((add_part("neck2", "cyl", (0, 0.34, 1.54), rot=(math.radians(8), 0, 0), scale=(0.048, 0.052, 0.28), mat=m_white, subsurf=1), "neck"))
    parts.append((add_part("head", "sphere", (0, 0.37, 1.70), scale=(0.072, 0.095, 0.072), mat=m_white, subsurf=1), "head"))
    parts.append((add_part("crown", "sphere", (0, 0.37, 1.765), scale=(0.046, 0.058, 0.024), mat=m_red, subsurf=1), "head"))
    parts.append((add_part("beak", "cone", (0, 0.54, 1.69), rot=(math.radians(92), 0, 0), scale=(0.026, 0.024, 0.22), mat=m_beak, subsurf=0, seg=8), "head"))
    add_eye_pair(0.41, 1.71, 0.058, 0.016, m_eye, m_hi, "head", parts)

    # Tall slender black legs
    for lname, lx in [("leg_l", 0.09), ("leg_r", -0.09)]:
        parts.append((add_part(f"{lname}_rod", "cyl", (lx, 0.0, 0.44), scale=(0.022, 0.024, 0.86), mat=m_black, subsurf=0, seg=8), lname))
        parts.append((add_part(f"{lname}_foot", "sphere", (lx, 0.04, 0.02), scale=(0.055, 0.09, 0.02), mat=m_black, subsurf=0, seg=8, rings=6), lname))

    bones = [
        ("body", None, (0, 0, 0.95), (0, 0.22, 0.95)),
        ("neck", "body", (0, 0.24, 1.08), (0, 0.36, 1.64)),
        ("head", "neck", (0, 0.36, 1.64), (0, 0.55, 1.70)),
        ("wing_l", "body", (0.18, 0.06, 1.02), (0.34, -0.18, 0.94)),
        ("wing_r", "body", (-0.18, 0.06, 1.02), (-0.34, -0.18, 0.94)),
        ("leg_l", "body", (0.09, 0, 0.86), (0.09, 0, 0.02)),
        ("leg_r", "body", (-0.09, 0, 0.86), (-0.09, 0, 0.02)),
    ]
    anims = {
        "Idle": (44, [
            ("neck", 1, (0, 0, 0), None), ("neck", 22, (12, 0, 10), None), ("neck", 44, (0, 0, 0), None),
            ("wing_l", 1, (0, 0, 0), None), ("wing_l", 22, (0, -8, 0), None), ("wing_l", 44, (0, 0, 0), None),
            ("wing_r", 1, (0, 0, 0), None), ("wing_r", 22, (0, 8, 0), None), ("wing_r", 44, (0, 0, 0), None),
        ]),
        "Walk": (28, [
            ("body", 1, (0, 0, 0), (0, 0, 0)), ("body", 14, (2, 0, 0), (0, 0, 0.03)), ("body", 28, (0, 0, 0), (0, 0, 0)),
            ("neck", 1, (-6, 0, 0), None), ("neck", 14, (8, 0, 0), None), ("neck", 28, (-6, 0, 0), None),
            ("wing_l", 1, (0, -6, 0), None), ("wing_l", 14, (0, -24, 0), None), ("wing_l", 28, (0, -6, 0), None),
            ("wing_r", 1, (0, 6, 0), None), ("wing_r", 14, (0, 24, 0), None), ("wing_r", 28, (0, 6, 0), None),
            ("leg_l", 1, (22, 0, 0), None), ("leg_l", 15, (-22, 0, 0), None), ("leg_l", 28, (22, 0, 0), None),
            ("leg_r", 1, (-22, 0, 0), None), ("leg_r", 15, (22, 0, 0), None), ("leg_r", 28, (-22, 0, 0), None),
        ]),
    }
    join_and_skin(parts, bones, anims, os.path.join(OUT_DIR, "crane.glb"))


# ==============================================================================
# 5. 大熊猫 (Giant Panda)
# ==============================================================================
def build_panda():
    reset_scene()
    m_white = make_mat("PandaWhite", (0.94, 0.92, 0.87), roughness=0.84, tex_kind="fur", alt_color=(0.82, 0.80, 0.74), seed=51)
    m_black = make_mat("PandaBlack", (0.09, 0.09, 0.11), roughness=0.80, tex_kind="fur", alt_color=(0.18, 0.18, 0.22), seed=52)
    m_hi = make_mat("EyeHi", (1.0, 1.0, 1.0), roughness=0.1, emission=(1, 1, 1), emission_strength=0.9)

    parts = []
    # Plump organic torso + black shoulder band
    parts.append((add_part("torso", "sphere", (0, -0.05, 0.56), scale=(0.36, 0.48, 0.34), mat=m_white, subsurf=1), "body"))
    parts.append((add_part("band", "sphere", (0, 0.22, 0.58), scale=(0.355, 0.20, 0.335), mat=m_black, subsurf=1), "body"))
    parts.append((add_part("tail", "sphere", (0, -0.52, 0.58), scale=(0.09, 0.08, 0.08), mat=m_white, subsurf=1), "body"))

    # Round head + snout + black ears + black eye patches
    parts.append((add_part("head", "sphere", (0, 0.48, 0.78), scale=(0.25, 0.24, 0.23), mat=m_white, subsurf=1), "head"))
    parts.append((add_part("snout", "sphere", (0, 0.68, 0.72), scale=(0.11, 0.09, 0.085), mat=m_white, subsurf=1), "head"))
    parts.append((add_part("nose", "sphere", (0, 0.76, 0.75), scale=(0.045, 0.032, 0.032), mat=m_black, subsurf=0, seg=8, rings=6), "head"))
    for s in (-1, 1):
        parts.append((add_part(f"ear_{s}", "sphere", (s * 0.19, 0.45, 0.98), scale=(0.085, 0.055, 0.085), mat=m_black, subsurf=1), "head"))
        parts.append((add_part(f"patch_{s}", "sphere", (s * 0.105, 0.67, 0.81), rot=(0, s * math.radians(15), 0), scale=(0.068, 0.035, 0.085), mat=m_black, subsurf=1), "head"))
        parts.append((add_part(f"eyehi_{s}", "sphere", (s * 0.105, 0.705, 0.825), scale=(0.016, 0.014, 0.016), mat=m_hi, subsurf=0, seg=8, rings=6), "head"))

    # 4 sturdy black legs
    for lname, (lx, ly) in [("leg_fl", (0.24, 0.24)), ("leg_fr", (-0.24, 0.24)), ("leg_bl", (0.24, -0.28)), ("leg_br", (-0.24, -0.28))]:
        parts.append((add_part(f"{lname}_m", "cyl", (lx, ly, 0.24), scale=(0.115, 0.125, 0.46), mat=m_black, subsurf=1), lname))
        parts.append((add_part(f"{lname}_p", "sphere", (lx, ly + 0.03, 0.06), scale=(0.12, 0.14, 0.07), mat=m_black, subsurf=1), lname))

    bones = [
        ("body", None, (0, 0, 0.56), (0, 0.28, 0.56)),
        ("head", "body", (0, 0.36, 0.74), (0, 0.68, 0.78)),
        ("leg_fl", "body", (0.24, 0.24, 0.46), (0.24, 0.24, 0.04)),
        ("leg_fr", "body", (-0.24, 0.24, 0.46), (-0.24, 0.24, 0.04)),
        ("leg_bl", "body", (0.24, -0.28, 0.46), (0.24, -0.28, 0.04)),
        ("leg_br", "body", (-0.24, -0.28, 0.46), (-0.24, -0.28, 0.04)),
    ]
    anims = {
        "Idle": (40, [
            ("body", 1, (0, 0, 0), (0, 0, 0)), ("body", 20, (0, 2, 0), (0, 0, -0.015)), ("body", 40, (0, 0, 0), (0, 0, 0)),
            ("head", 1, (0, 0, 0), None), ("head", 15, (6, 0, 10), None), ("head", 30, (-4, 0, -10), None), ("head", 40, (0, 0, 0), None),
        ]),
        "Walk": (28, [
            ("body", 1, (0, 4, 0), (0, 0, 0)), ("body", 15, (0, -4, 0), (0, 0, 0.02)), ("body", 28, (0, 4, 0), (0, 0, 0)),
            ("leg_fl", 1, (18, 0, 0), None), ("leg_fl", 15, (-18, 0, 0), None), ("leg_fl", 28, (18, 0, 0), None),
            ("leg_br", 1, (18, 0, 0), None), ("leg_br", 15, (-18, 0, 0), None), ("leg_br", 28, (18, 0, 0), None),
            ("leg_fr", 1, (-18, 0, 0), None), ("leg_fr", 15, (18, 0, 0), None), ("leg_fr", 28, (-18, 0, 0), None),
            ("leg_bl", 1, (-18, 0, 0), None), ("leg_bl", 15, (18, 0, 0), None), ("leg_bl", 28, (-18, 0, 0), None),
        ]),
    }
    join_and_skin(parts, bones, anims, os.path.join(OUT_DIR, "panda.glb"))


# ==============================================================================
# 6. 大海龟 (Sea Turtle)
# ==============================================================================
def build_turtle():
    reset_scene()
    m_shell = make_mat("TurtleShell", (0.20, 0.40, 0.24), roughness=0.58, tex_kind="shell", alt_color=(0.10, 0.18, 0.10), seed=61)
    m_rim = make_mat("TurtleRim", (0.72, 0.62, 0.40), roughness=0.65, tex_kind="fur", alt_color=(0.56, 0.46, 0.28), seed=62)
    m_skin = make_mat("TurtleSkin", (0.40, 0.54, 0.32), roughness=0.72, tex_kind="fur", alt_color=(0.28, 0.40, 0.22), seed=63)
    m_eye = make_mat("EyeDark", (0.04, 0.04, 0.05), roughness=0.12)
    m_hi = make_mat("EyeHi", (1.0, 1.0, 1.0), roughness=0.1, emission=(1, 1, 1), emission_strength=0.8)

    parts = []
    # Domed shell + golden-tan rim + belly plastron
    parts.append((add_part("shell", "sphere", (0, 0, 0.24), scale=(0.38, 0.48, 0.22), mat=m_shell, subsurf=1), "body"))
    parts.append((add_part("rim", "cyl", (0, 0, 0.16), scale=(0.40, 0.50, 0.06), mat=m_rim, subsurf=1), "body"))
    parts.append((add_part("tail", "cone", (0, -0.52, 0.15), rot=(math.radians(-90), 0, 0), scale=(0.045, 0.045, 0.14), mat=m_skin, subsurf=1), "body"))
    # Head
    parts.append((add_part("neck", "cyl", (0, 0.48, 0.20), rot=(math.radians(78), 0, 0), scale=(0.075, 0.075, 0.22), mat=m_skin, subsurf=1), "head"))
    parts.append((add_part("head", "sphere", (0, 0.64, 0.24), scale=(0.10, 0.13, 0.095), mat=m_skin, subsurf=1), "head"))
    add_eye_pair(0.71, 0.26, 0.072, 0.022, m_eye, m_hi, "head", parts)
    # 4 Flippers
    parts.append((add_part("fl", "sphere", (0.42, 0.22, 0.12), rot=(0, 0, math.radians(-22)), scale=(0.24, 0.10, 0.045), mat=m_skin, subsurf=1), "fl"))
    parts.append((add_part("fr", "sphere", (-0.42, 0.22, 0.12), rot=(0, 0, math.radians(22)), scale=(0.24, 0.10, 0.045), mat=m_skin, subsurf=1), "fr"))
    parts.append((add_part("bl", "sphere", (0.34, -0.32, 0.11), rot=(0, 0, math.radians(32)), scale=(0.16, 0.085, 0.04), mat=m_skin, subsurf=1), "bl"))
    parts.append((add_part("br", "sphere", (-0.34, -0.32, 0.11), rot=(0, 0, math.radians(-32)), scale=(0.16, 0.085, 0.04), mat=m_skin, subsurf=1), "br"))

    bones = [
        ("body", None, (0, 0, 0.20), (0, 0.25, 0.20)),
        ("head", "body", (0, 0.44, 0.20), (0, 0.72, 0.25)),
        ("fl", "body", (0.28, 0.22, 0.12), (0.58, 0.18, 0.10)),
        ("fr", "body", (-0.28, 0.22, 0.12), (-0.58, 0.18, 0.10)),
        ("bl", "body", (0.24, -0.30, 0.11), (0.46, -0.38, 0.09)),
        ("br", "body", (-0.24, -0.30, 0.11), (-0.46, -0.38, 0.09)),
    ]
    anims = {
        "Idle": (44, [
            ("head", 1, (0, 0, 0), None), ("head", 22, (6, 0, 8), None), ("head", 44, (0, 0, 0), None),
        ]),
        "Walk": (32, [
            ("body", 1, (0, 2, 0), (0, 0, 0)), ("body", 16, (0, -2, 0), (0, 0, 0.015)), ("body", 32, (0, 2, 0), (0, 0, 0)),
            ("fl", 1, (0, 0, 18), None), ("fl", 16, (0, 0, -18), None), ("fl", 32, (0, 0, 18), None),
            ("fr", 1, (0, 0, 18), None), ("fr", 16, (0, 0, -18), None), ("fr", 32, (0, 0, 18), None),
            ("bl", 1, (0, 0, -14), None), ("bl", 16, (0, 0, 14), None), ("bl", 32, (0, 0, -14), None),
            ("br", 1, (0, 0, -14), None), ("br", 16, (0, 0, 14), None), ("br", 32, (0, 0, -14), None),
        ]),
    }
    join_and_skin(parts, bones, anims, os.path.join(OUT_DIR, "turtle.glb"))


if __name__ == "__main__":
    build_deer()
    build_fox()
    build_rabbit()
    build_crane()
    build_panda()
    build_turtle()
    print("[animals] All 6 animals built successfully!", flush=True)
