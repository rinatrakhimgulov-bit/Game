import bpy,sys,json
from pathlib import Path
src,out=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src,use_anim=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
names=list(rig.pose.bones.keys())
print('BONES',names,flush=True)
d={}
for a in bpy.data.actions:
 rig.animation_data.action=a
 n=a.name.split('|')[-1];l,h=a.frame_range
 frames=[]
 for i in range(101):
  f=l+(h-l)*i/100
  bpy.context.scene.frame_set(int(f),subframe=f%1);bpy.context.view_layer.update()
  frames.append({k:[list((rig.matrix_world@rig.pose.bones[k].matrix).translation),list((rig.matrix_world@rig.pose.bones[k].matrix).to_quaternion())] for k in names})
 d[n]=frames
Path(out).write_text(json.dumps(d,separators=(',',':')))
