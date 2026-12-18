import bpy,sys,json
from pathlib import Path
src,out=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src,use_anim=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
names=['lowerarm_l','lowerarm_r','hand_l','hand_r','pelvis','spine_01','spine_03','head','upperarm_l','upperarm_r','thigh_l','calf_l','foot_l','ball_l','thigh_r','calf_r','foot_r','ball_r']
print([b.name for b in rig.pose.bones])
def pose(fr):
 frame=int(fr)
 bpy.context.scene.frame_set(frame,subframe=fr-frame)
 return {**{k:list(rig.matrix_world@rig.pose.bones[k].head) for k in names}, **{k+"Q":list((rig.matrix_world@rig.pose.bones[k].matrix).to_quaternion()) for k in ("foot_l","foot_r")}}
outData={}
for k in ['CenterSlash','CenterSlashCombo']:
 a=next(a for a in bpy.data.actions if a.name.endswith('|'+k))
 rig.animation_data.action=a
 f0,f1=a.frame_range
 outData[k]=[pose(f0+i*(f1-f0)/120) for i in range(121)]
Path(out).write_text(json.dumps(outData))
