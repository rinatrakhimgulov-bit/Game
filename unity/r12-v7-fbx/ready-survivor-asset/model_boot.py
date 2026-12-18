import bpy,sys,math,json
from pathlib import Path
from mathutils import Vector, Matrix, Quaternion

models,out=map(Path,sys.argv[-2:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(out.parent/'unity-fbx/Assets/Iskazhenie/Models/Survivor.fbx'),use_anim=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.find_armature()==rig)
before=set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(models/'Survivor_Original.glb'))
new=set(bpy.context.scene.objects)-before
texture=next(m for o in new if o.type=='MESH' for m in o.data.materials if m and m.name.startswith('tripo'))
mesh.data.materials.clear();mesh.data.materials.append(texture)
for o in new:bpy.data.objects.remove(o,do_unlink=True)
clip=next(a for a in bpy.data.actions if a.name.endswith('|CenterSlash'))
rig.animation_data.action=clip
W=rig.matrix_world
Wi=W.inverted()
up=Vector((0,0,1))
forward=Vector((0,-1,0))
anat_right=Vector((-1,0,0))
def bone(n):return rig.pose.bones[n]
def mat(n):return W @ bone(n).matrix
def pos(n):return mat(n).translation
def rot(n):return mat(n).to_quaternion()
def assign(n,m):
    bone(n).matrix=Wi@m
    bpy.context.view_layer.update()
def move(n,delta):
    m=mat(n);m.translation+=delta;assign(n,m)
def turn(n,q):
    m=mat(n); pt=m.translation.copy(); m=q.to_matrix().to_4x4()@m; m.translation=pt; assign(n,m)
def sample(p):
    for pb in rig.pose.bones:pb.matrix_basis=Matrix.Identity(4)
    rig.animation_data.action=clip
    x=clip.frame_range[0]+p*(clip.frame_range[1]-clip.frame_range[0]);f=int(x)
    bpy.context.scene.frame_set(f,subframe=x-f)
    bpy.context.view_layer.update()
    saved={pb.name:pb.matrix_basis.copy() for pb in rig.pose.bones}
    rig.animation_data.action=None
    for pb in rig.pose.bones:pb.matrix_basis=saved[pb.name]
    bpy.context.view_layer.update()

def within(a,b):return max(-1,min(1,a.normalized().dot(b.normalized())))
def pose_angle(a,b):return math.degrees(math.acos(within(a,b)))
def solve(upper,lower,end,target,pole,wrist_rotation=None):
    a0,k0,f0=map(pos,(upper,lower,end)); a=(k0-a0).length;b=(f0-k0).length
    delta=target-a0;n=delta.normalized()
    d=max(abs(a-b)+.00005,min(a+b-.00005,delta.length))
    along=(a*a-b*b+d*d)/(2*d)
    dirn=pole-n*pole.dot(n)
    if dirn.length<1e-5:return None
    knee=a0+n*along+dirn.normalized()*math.sqrt(max(0,a*a-along*along)); reach=a0+n*d
    turn(upper,(k0-a0).rotation_difference(knee-a0))
    turn(lower,(pos(end)-pos(lower)).rotation_difference(reach-pos(lower)))
    if wrist_rotation is not None:turn(end,wrist_rotation@rot(end).inverted())
    return {'error_mm':1000*(pos(end)-target).length,'angle_deg':pose_angle(pos(upper)-pos(lower),pos(end)-pos(lower))}

def fix_right_boot():
    ankle=pos('foot_r')
    fwd=(pos('ball_r')-ankle);fwd.z=0;unit=fwd.length/.144;fwd.normalize()
    outside=up.cross(fwd).normalized()
    if outside.dot(ankle-pos('foot_l'))<0:outside=-outside
    ds=bpy.context.evaluated_depsgraph_get();ev=mesh.evaluated_get(ds);ms=ev.to_mesh()
    groups={v.index:v.name for v in mesh.vertex_groups}
    pbone=rig.pose.bones
    inv_world=mesh.matrix_world.inverted()
    w0=rig.matrix_world
    mats={b.name:(inv_world@w0@b.matrix@b.bone.matrix_local.inverted()@w0.inverted()@mesh.matrix_world).to_3x3() for b in pbone}
    def w_r(v):
        return sum(g.weight for g in v.groups if groups.get(g.group) in ('foot_r','ball_r'))
    def step(v):
        v=max(0,min(1,v));return v*v*(3-2*v)
    def collect(m):
        out=[]
        for i,v in enumerate(m.vertices):
            d=(ev.matrix_world@v.co-ankle)/unit
            if w_r(mesh.data.vertices[i])<.45 or d.z>-.028 or d.z<-.30:continue
            t=d.dot(fwd);x=d.dot(outside)
            if abs(x)>.115 or t<.040 or t>.28:continue
            out.append((i,x,t,d.z))
        return out
    before=collect(ms)
    ev.to_mesh_clear()
    changed=0
    for i,x,t,z in before:
        mask=step((t-.05)/.12)*step((-.028-z)/.055)
        if mask<.0005:continue
        dAlong=.003-.013*step((x+.020)/.067)
        delta=(outside*(-.017)+fwd*dAlong)*(unit*mask)
        mat=Matrix(((0,0,0),(0,0,0),(0,0,0)))
        v=mesh.data.vertices[i]
        total=0
        for g in v.groups:
            n=groups.get(g.group)
            if n not in mats:continue
            total+=g.weight
            bm=mats[n]
            for a in range(3):
                for b in range(3):
                    mat[a][b]+=g.weight*bm[a][b]
        if total<.45:continue
        for a in range(3):
            for b in range(3):mat[a][b]/=total
        if abs(mat.determinant())<.00001:continue
        v.co+=mat.inverted()@(inv_world.to_3x3()@delta)
        changed+=1
    mesh.data.update();bpy.context.view_layer.update()
    ev=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());ms=ev.to_mesh()
    after=collect(ms)
    ev.to_mesh_clear()
    def apex(points):
        near=sorted(points,key=lambda c:c[2],reverse=True)[:24]
        return sum(v[1] for v in near)/len(near)
    return {'changed_vertices':changed,'apex_before_mm':1000*apex(before),'apex_after_mm':1000*apex(after)}
import numpy as np
old=np.array([(v.co.x,v.co.y,v.co.z) for v in mesh.data.vertices],dtype=np.float64)
sample(0)
bootEdit=fix_right_boot()
new=np.array([(v.co.x,v.co.y,v.co.z) for v in mesh.data.vertices],dtype=np.float64)
np.savez(out/'boot-control-points.npz',old=old,new=new)
print('BOOT_CONTROL_POINTS',len(old),bootEdit)
