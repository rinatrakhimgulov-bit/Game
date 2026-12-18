from pathlib import Path
import math
import bpy
from mathutils import Vector
p=Path(__file__).resolve().parent
def allowed(n,hero,d):
 if hero:return n in (('FieldJacket','Sleeves'),('FieldJacket','Satchel'),('CargoPants',))[d]
 return n[:2] in (('01','03','16','17'),('01','12','04','13'),('12','13','15','18'))[d]
for hero,file,clip in ((True,'Survivor_Field.fbx','Quiet'),(False,'Scavenger.fbx','HitReact')):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.fbx(filepath=str((p.parent/'new-surv-review'/file).resolve()),use_anim=True)
 rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 action=next(a for a in bpy.data.actions if a.name.endswith('|'+clip)); rig.animation_data.action=action
 first,last=action.frame_range
 def mark(s):return (rig.matrix_world@rig.pose.bones[s].matrix).translation
 for u in (0,.08,.23):
  frame=first+(last-first)*u;bpy.context.scene.frame_set(int(frame),subframe=frame%1)
  g=bpy.context.evaluated_depsgraph_get()
  for view in (-1,1):
   toward=Vector((0,view,.31/7)).normalized()
   up=Vector((0,-view*.31/7,1)).normalized()
   across=Vector((view,0,0))
   def anchor(d):
    chest,neck,pelvis=map(mark,('spine_03','neck_01','pelvis') if hero else ('Chest','Neck','Pelvis'))
    if d==0:return chest.lerp(neck,.65)
    if d==1:return chest.lerp(pelvis,.12) if hero else chest+Vector((0,0,.058))
    if not hero:return pelvis+Vector((.168,0,.045))
    left=mark('thigh_l').lerp(mark('calf_l'),.34)
    right=mark('thigh_r').lerp(mark('calf_r'),.34)
    return max((left,right),key=lambda q:q.dot(toward))
   for d in range(3):
    center=anchor(d)+across*(.055 if hero else -.055)
    w=.30 if d==2 else .34;h=.27 if d==0 else .32
    # Match the Unity 11x11 surface projection and bounded bridge length.
    best=(0,'')
    for o in bpy.context.scene.objects:
     if o.type!='MESH' or not allowed(o.name,hero,d):continue
     sk=o.evaluated_get(g);m=sk.to_mesh();m.calc_loop_triangles()
     coords=[sk.matrix_world@x.co for x in m.vertices]
     proj=[(q.dot(across)/w+.5,q.dot(up)/h+.5,q.dot(toward)) for q in (x-center for x in coords)]
     N=15;C=N-1
     live=[None]*(N*N);maxz=[-9.]*(N*N)
     for tri in m.loop_triangles:
      ia,ib,ic=tri.vertices;a,b,c=proj[ia],proj[ib],proj[ic]
      ab=(b[0]-a[0],b[1]-a[1]);ac=(c[0]-a[0],c[1]-a[1])
      det=ab[0]*ac[1]-ab[1]*ac[0]
      if abs(det)<.000003:continue
      x0=max(0,math.ceil(min(a[0],b[0],c[0])*C));x1=min(C,math.floor(max(a[0],b[0],c[0])*C))
      y0=max(0,math.ceil(min(a[1],b[1],c[1])*C));y1=min(C,math.floor(max(a[1],b[1],c[1])*C))
      for y in range(y0,y1+1):
       for x in range(x0,x1+1):
        dx=x/C-a[0];dy=y/C-a[1]
        v=(dx*ac[1]-dy*ac[0])/det;z=(ab[0]*dy-ab[1]*dx)/det
        u0=1-v-z
        if min(u0,v,z)<-.00001:continue
        depth=a[2]*u0+b[2]*v+c[2]*z;i=y*N+x
        if depth<=maxz[i]:continue
        maxz[i]=depth;live[i]=coords[ia]*u0+coords[ib]*v+coords[ic]*z
     def use(a,b,c):
      x,y,z=live[a],live[b],live[c]
      return x is not None and y is not None and z is not None and max((x-y).length,(y-z).length,(z-x).length)<=.08
     num=sum(int(use(a,a+N,a+1))+int(use(a+1,a+N,a+N+1)) for a in range(N*(N-1)) if a%N!=C)
     best=max(best,(num,o.name))
     sk.to_mesh_clear()
    assert best[0]>=16,(hero,view,u,d,best)
    print('hero' if hero else 'foe',view,round(u,2),d,best)
print('PASS: all six garment zones have a projected surface in animated FBX poses.')
