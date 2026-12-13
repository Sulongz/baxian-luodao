"""渲染模型的正面、四分之三、侧面、背面（静止 T 字或某个动作帧），拼成一张图检查外观。
用法：Blender -b --factory-startup -P tools/blender/preview_turntable.py -- <模型.glb> <输出.png> [动作名] [帧比例0-1]"""
import bpy, sys, math, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--')+1:]; src, out = a[0], a[1]
act_name = a[2] if len(a) > 2 else None; frac = float(a[3]) if len(a) > 3 else 0.0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
sc = bpy.context.scene
if arm and arm.animation_data:
    if act_name:
        act = bpy.data.actions[act_name]; arm.animation_data.action = act
        if act.slots: arm.animation_data.action_slot = act.slots[0]
        f0, f1 = act.frame_range; sc.frame_set(int(f0 + (f1 - f0) * frac))
    else:
        arm.animation_data.action = None
        for pb in arm.pose.bones: pb.location=(0,0,0); pb.rotation_quaternion=(1,0,0,0)
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: sc.render.engine = eng; break
    except Exception: pass
sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.74, 0.82, 1); bg.inputs[1].default_value = 0.9
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
sun.data.energy = 3.2; sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'SUN')); sc.collection.objects.link(fill)
fill.data.energy = 0.8; fill.rotation_euler = (math.radians(70), 0, math.radians(150))
R = 520; sc.render.resolution_x = R; sc.render.resolution_y = R
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
bpy.context.view_layer.update()
pts = []
for o in bpy.data.objects:
    if o.type == 'MESH':
        dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg)
        pts += [e.matrix_world @ v.co for v in e.data.vertices]
zmax = max(p.z for p in pts); zmin = min(p.z for p in pts)
H = zmax - zmin; cz = (zmax + zmin) / 2
xs = max(max(abs(p.x) for p in pts), max(abs(p.y) for p in pts))
cam.data.ortho_scale = max(H, 2 * xs) * 1.12
tiles = []
for ang in (0, 35, 90, 180):
    t = math.radians(ang); d = 3
    cam.location = (d * math.sin(t), -d * math.cos(t), cz)
    cam.rotation_euler = (math.radians(90), 0, t)
    p = bpy.app.tempdir + 'tt.png'; sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(p); px = np.array(im.pixels[:]).reshape(R, R, 4); bpy.data.images.remove(im)
    tiles.append(px)
m = np.concatenate(tiles, axis=1)
img = bpy.data.images.new('m', m.shape[1], m.shape[0]); img.pixels = m.ravel().tolist()
img.filepath_raw = out; img.file_format = 'PNG'; img.save(); print('SAVED', out, sc.render.engine)
