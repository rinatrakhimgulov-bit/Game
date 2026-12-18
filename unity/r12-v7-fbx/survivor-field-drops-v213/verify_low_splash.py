from pathlib import Path
import math,re
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-drops-v212'/'FieldHitDuel.cs').read_text()
assert s.split('        void ClearHitArt')[1].replace('V2.13','V2.12')==old.split('        void ClearHitArt')[1]
before=old.split('        void UpdateImpactDrops')[0]
assert s.split('        void UpdateImpactDrops')[0]==before.replace('        bool dropsOnHero;\n','')
assert 'attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact' in s
assert 'if(!show){ResetImpactDrops();return;}' in s
assert 'Color32 pigment=i%6==0?new Color32(219,31,43,255):new Color32(187,16,34,255);' in s
assert 'dropOrigin=ImpactSurface(evt,onHero,heavy,away,towardCamera);' in s
m=re.search(r'return frontThigh-away\*([.\d]+)f\+towardCamera\*([.\d]+)f;',s)
push,visible=map(float,m.groups());assert visible>.10
for file,clip,hip,knee,scale in (
 ('Survivor_Field.fbx','Quiet',('thigh_l','thigh_r'),('calf_l','calf_r'),1.0),
 ('Scavenger.fbx','HitReact',('Thigh.L','Thigh.R'),('Shin.L','Shin.R'),1.0),
):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.fbx(filepath=str((p.parent/'new-surv-review'/file).resolve()),use_anim=True)
 rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 action=next(a for a in bpy.data.actions if a.name.endswith('|'+clip))
 rig.animation_data.action=action
 first,last=action.frame_range
 good=total=0
 for u in (0,.075,.16,.28,.4,.6,.77,.94):
  f=first+(last-first)*u
  bpy.context.scene.frame_set(int(f),subframe=f%1)
  g=bpy.context.evaluated_depsgraph_get()
  trees=[(o.matrix_world.inverted(),BVHTree.FromObject(o,g)) for o in meshes]
  mark=lambda n:(rig.matrix_world@rig.pose.bones[n].matrix).translation
  away=Vector((-1,0,0))
  thighs=[mark(h).lerp(mark(k),.34) for h,k in zip(hip,knee)]
  for sign in (-1,1):
   camera=Vector((0,sign,.31/7)).normalized()
   flat=Vector((0,sign,0))
   thigh=max(thighs,key=lambda t:t.dot(flat-away*.34))
   pos=thigh-away*(push/scale)+camera*(visible/scale)
   for bias in ((0,0,0),(.025,0,0),(-.025,0,0),(0,0,.033),(0,0,-.033)):
    q=pos+Vector(bias);total+=1
    blocked=any(tree and tree.ray_cast(inv@q,(inv.to_3x3()@camera).normalized(),2)[0] is not None for inv,tree in trees)
    if not blocked:good+=1
 assert good>=total*.95,(file,good,total)
 print(file,'visible rays',good,'/',total)
print('PASS: shared approved red palette, near-side lower-thigh origins checked against both animated meshes. Runtime Unity not tested.')
