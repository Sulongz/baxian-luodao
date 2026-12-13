"""把一个绑好骨的 glb 每个动作截几帧，拼成一张总览图，用来检查变形。
用法：Blender -b --factory-startup -P tools/blender/preview_anims.py -- <模型.glb> <输出.png> [正面|侧面]"""
import bpy, sys, math, numpy as np
a = sys.argv[sys.argv.index('--')+1:]; src, out = a[0], a[1]; view = a[2] if len(a) > 2 else 'front'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.32, 0.36, 0.42)
R = 300; sc.render.resolution_x = R; sc.render.resolution_y = R
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
import mathutils
zs = [ (mesh.matrix_world @ mathutils.Vector(c)).z for c in mesh.bound_box ]
H = max(zs); cam.data.ortho_scale = H * 1.35
if view == 'side': cam.location = (H*3, 0, H*0.5); cam.rotation_euler = (math.radians(90), 0, math.radians(90))
else: cam.location = (0, -H*3, H*0.5); cam.rotation_euler = (math.radians(90), 0, 0)
rows = []
for act in sorted(bpy.data.actions, key=lambda x: x.name):
    arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and act.slots: arm.animation_data.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    tiles = []
    for i in range(5):
        sc.frame_set(int(f0 + (f1 - f0) * i / 4))
        sc.render.filepath = '/tmp/_tile.png'
        p = bpy.app.tempdir + 'tile.png'; sc.render.filepath = p
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(p); px = np.array(im.pixels[:]).reshape(R, R, 4); bpy.data.images.remove(im)
        tiles.append(px)
    rows.append(np.concatenate(tiles, axis=1)); print('ROW', act.name)
m = np.concatenate(rows[::-1], axis=0)
img = bpy.data.images.new('m', m.shape[1], m.shape[0]); img.pixels = m.ravel().tolist()
img.filepath_raw = out; img.file_format = 'PNG'; img.save(); print('SAVED', out)
