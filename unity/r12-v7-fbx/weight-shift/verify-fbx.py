import bpy,sys,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=sys.argv[-1],use_anim=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
clip=next(a for a in bpy.data.actions if a.name.endswith('|CenterSlash'))
rig.animation_data.action=clip
bpy.context.scene.frame_set(int(clip.frame_range[0]))
def p(name):return rig.matrix_world@rig.pose.bones[name].head
legs=[tuple(p(f'{n}_{s}') for n in ('thigh','calf','foot')) for s in ('l','r')]
def plan(hip,knee,foot,c1,c2):
 v=foot-hip;d=v.length
 if not abs(c1-c2)+.00005<d<c1+c2-.00005:return None
 n=v/d;q=knee-hip;pole=q-n*q.dot(n)
 if pole.length<1e-5:return None
 along=(c1*c1-c2*c2+d*d)/(2*d)
 return hip+n*along+pole.normalized()*math.sqrt(max(0,c1*c1-along*along))
limit=0;worst=0;actual=[]
for front in [-1,1]:
 for i in range(337):
  x=2*math.pi*i/336
  target=Vector((.023*math.sin(x),front*.033*math.sin(x+.46),-.009+.005*math.cos(2*x)))
  def calc(d):
   result=[]
   for h,j,f in legs:
    c1=(j-h).length;c2=(f-j).length
    target_k=plan(h+d,j,f,c1,c2)
    if target_k is None:return []
    result.append(max(abs((target_k-h-d).length-c1),abs((f-target_k).length-c2)))
   return result
  outputs=calc(target); d=target
  if not outputs:
   limit+=1;lo=0;hi=1
   for _ in range(9):
    mid=(lo+hi)*.5
    if calc(target*mid):lo=mid
    else:hi=mid
   d=target*lo;outputs=calc(d)
  assert len(outputs)==2
  worst=max(worst,*outputs);actual.append(d.length)
assert worst<1e-5
print('VERIFIED',len(actual),'FBX stance samples; max pelvis displacement',round(max(actual)*100,2),'cm; segment residual',worst,'m; limited',limit)
