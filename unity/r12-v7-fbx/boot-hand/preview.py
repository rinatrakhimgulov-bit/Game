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
sample(0)
bootEdit=fix_right_boot()
print("RIGHT_BOOT_EDIT",bootEdit)

sample(0)
rest={}
hips={}
for side in ('l','r'):
    a0,k0,f0=[pos(n+'_'+side) for n in ('thigh','calf','foot')]
    line=(f0-a0).normalized();pole=(k0-a0)-line*(k0-a0).dot(line)
    rest[side]=(f0,rot('foot_'+side),pole.normalized())
restface=rot('head').inverted()@forward
def aim_torso(lean):
    neck=pos('neck_01'); spine=pos('spine_01'); cur=neck-spine
    wanted=up*math.cos(math.radians(lean))+forward*math.sin(math.radians(lean))
    turn('spine_01',cur.rotation_difference(wanted))
def foot(side,shift,yaw):
    f,q,pole=rest[side]; r=Quaternion(up,math.radians(yaw))
    return solve('thigh_'+side,'calf_'+side,'foot_'+side,f+forward*shift,r@pole,r@q)
scene=bpy.context.scene
before=set(scene.objects)
bpy.ops.import_scene.gltf(filepath=str(models/'Machete.glb'))
props={o:o.matrix_world.copy() for o in set(scene.objects)-before if o.parent is None}
def point(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.085))
floor=bpy.context.object
matf=bpy.data.materials.new('Slate');matf.diffuse_color=(.038,.047,.061,1);floor.data.materials.append(matf)
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.24,.25,.28)
for location,power,size in [((-3,-3.3,4),460,3.8),((2,-3,3),260,3),((2,2,4),620,3)]:
    bpy.ops.object.light_add(type='AREA',location=location);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;point(o,(0,-.08,.93))
bpy.ops.object.camera_add(location=(-5.6,-2.0,1.25));cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=2.63;point(cam,(0,-.27,.88))
scene.render.engine='CYCLES';scene.cycles.samples=20;scene.cycles.use_denoising=False
scene.render.resolution_x=590;scene.render.resolution_y=650;scene.view_settings.view_transform='AgX'
def sat(x):return min(1,max(0,x))
def phase(t,a,b):return sat((t-a)/(b-a))
def ramp(t,a,b):
    v=phase(t,a,b)
    return v*v*(3-2*v)
def bump(t,a,b):
    v=phase(t,a,b)
    return 16*v*v*(1-v)*(1-v)
def axisrot(a,d):return Quaternion(a,math.radians(d))
def wheel(n,a,d):turn(n,axisrot(a,d))
def limited(q,cap):return Quaternion(q.axis,min(q.angle,math.radians(cap)))
def go(n,m,e,t,p,q=None,bounds=None):
    if bounds:
        h,k,a=map(pos,(n,m,e));l1=(h-k).length;l2=(a-k).length
        direction=(t-h).normalized()
        lim=lambda x:math.sqrt(l1*l1+l2*l2-2*l1*l2*math.cos(math.radians(x)))
        t=h+direction*max(lim(bounds[0]),min(lim(bounds[1]),(t-h).length))
    return solve(n,m,e,t,p,q)
def flat(v):return Vector((v.x,v.y,0))
def remap(t):
    knots=[(0,0),(.15,.115),(.235,.198),(.30,.265),(.37,.37),(.48,.49),(.75,.78),(1,1)]
    for (a,b),(c,d) in zip(knots,knots[1:]):
        if t<=c:return b+(d-b)*phase(t,a,c)
    return 1
sample(0)
lower=('Root','pelvis','thigh_l','calf_l','foot_l','ball_l','thigh_r','calf_r','foot_r','ball_r')
lower={n:bone(n).matrix_basis.copy() for n in lower if n in rig.pose.bones}
hand='hand_r'
palm0=pos(hand).lerp((pos('middle_01_r')+pos('index_01_r'))*.5,.88)
bladeOffset=rot(hand).inverted()@(palm0-pos(hand))
# The Unity grip is parented to the right palm; preview uses the same fixed grip direction.
facing=(forward-up*.68).normalized()
bladeLocal=rot(hand).inverted()@facing
toe={s:flat(pos('ball_'+s)-pos('foot_'+s)).normalized() for s in 'lr'}
f=(toe['l']+toe['r']).normalized()
faceLocal=rot('head').inverted()@(f if f.dot(forward)>.5 else forward)
leftLeads=(rest['l'][0]-rest['r'][0]).dot(forward)>=0
front='l' if leftLeads else 'r'
neut={s:rest[s][0]+forward*(-.055 if s==front else .09) for s in 'lr'}
mid=(neut['l']+neut['r'])*.5
yaw={}
for s in 'lr':
    t=forward if s==front else flat(mid-neut[s]).normalized()
    cap=26 if s==front else 19
    yaw[s]=max(-cap,min(cap,math.degrees(math.atan2(toe[s].cross(t).dot(up),toe[s].dot(t)))))
sign=1 if up.cross(pos('upperarm_r')-pos('upperarm_l')).dot(forward)>=0 else -1
scene.cycles.samples=12;scene.render.resolution_x=450;scene.render.resolution_y=480
cam.location=(-6,-.3,1.30);cam.data.ortho_scale=2.28;point(cam,(0,-.17,.92))
report={}
idlePose={n.name:n.matrix_basis.copy() for n in rig.pose.bones}
stanceSide=flat(rest[front][0]-rest['r' if front=='l' else 'l'][0])
outFoot=(stanceSide-forward*stanceSide.dot(forward)).normalized()
spread=forward*.10+outFoot*.025
relax=yaw.copy()
relax[front]=max(-30,min(30,math.degrees(math.atan2(toe[front].cross(forward).dot(up),toe[front].dot(forward)))))
rear='r' if front=='l' else 'l'
screen=Vector((-1,0,0))
relax[rear]=max(-44,min(44,math.degrees(math.atan2(toe[rear].cross(screen).dot(up),toe[rear].dot(screen)))))
hipLateral=flat(pos('thigh_l')-pos('thigh_r')).normalized()
rollAxis=hipLateral.cross(-up).normalized()
def mix_pose(amount):
    for pb in rig.pose.bones:
        loc,q,scale=pb.matrix_basis.decompose()
        il,iq,isc=idlePose[pb.name].decompose()
        pb.matrix_basis=Matrix.LocRotScale(il.lerp(loc,amount),iq.slerp(q,amount),scale)
    bpy.context.view_layer.update()
def boot_probe(s):
    ev=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());ms=ev.to_mesh()
    ankle=pos('foot_'+s);axis=flat(pos('ball_'+s)-ankle);length=axis.length;axis.normalize()
    side=up.cross(axis).normalized()
    heel=[];toe=[]
    for vertex in ms.vertices:
        world=ev.matrix_world@vertex.co
        d=world-ankle
        if d.z>-.025 or d.z<-.31 or abs(d.dot(side))>.095:continue
        along=d.dot(axis)
        if -.105<=along<.015:heel.append((world.z,along))
        elif length*.52<=along<=length+.07:toe.append((world.z,along))
    ev.to_mesh_clear()
    assert len(heel)>=8 and len(toe)>=8,(s,len(heel),len(toe))
    return min(heel),min(toe)
corrections={'l':[0.0,0.0],'r':[0.0,0.0]}
def lower_pose(pct,gscale):
    sample(.37 if pct<.37 else remap(pct))
    amount=ramp(pct,.012,.37) if pct<.37 else 1-ramp(pct,.71,.985)
    if amount<1:mix_pose(amount)
    for n,m in lower.items():bone(n).matrix_basis=m
    bpy.context.view_layer.update()
    release=ramp(pct,.23,.37)*(1-ramp(pct,.445,.69))
    load=ramp(pct,.10,.37)*(1-ramp(pct,.48,.95))
    calm=1-max(release,load)
    step=ramp(pct,.055,.325)*(1-ramp(pct,.63,.955))
    lift=.031*bump(pct,.055,.325)+.037*bump(pct,.63,.955)
    move('pelvis',(forward*(.014+.076*(1-load)+.17*load)+outFoot*(.037*(1-step))+up*(.008*(1-load)-.074*load+min(corrections["l"][1],corrections["r"][1])*(1-step)))*gscale)
    wheel('pelvis',up,(sign*15*release-43*(1-step))*gscale)
    wheel('pelvis',rollAxis,-2*(1-step)*gscale)
    foots={}; targets={}; desireds={}; poles={}
    for s in 'lr':
        _,q,pole=rest[s];footGoal=neut[s].copy()
        yawFoot=yaw[s]+(relax[s]-yaw[s])*(1-step)
        toeAxis=axisrot(up,yawFoot)@toe[s]
        desired=axisrot(up.cross(toeAxis),corrections[s][0]*(1-step))@axisrot(up,yawFoot)@q
        footGoal+=up*corrections[s][1]*(1-step)
        if s==front:footGoal+=gscale*(forward*(.32*step)+(forward*.061+outFoot*.025)*(1-step)+up*lift)
        else:footGoal-=(.035*outFoot+.003*forward)*(1-step)
        poleExtra=(16 if s=='l' else -25)*(1-step)
        targets[s]=footGoal;desireds[s]=desired;poles[s]=axisrot(up,yawFoot*.68+poleExtra)@pole
    weight=(1-step)**2*(3-2*(1-step))
    if weight>.0001:
        targetAngles={}
        for s,angle,cap in [('l',153,167.5),('r',175.5,167.5+8.5*weight)]:
            h,k,f=(pos(n+'_'+s) for n in ('thigh','calf','foot'))
            r1=(h-k).length;r2=(k-f).length
            d2=(h-targets[s]).length_squared
            cosine=max(-1,min(1,(r1*r1+r2*r2-d2)/(2*r1*r2)))
            current=math.degrees(math.acos(cosine))
            targetAngles[s]=min(current+(angle-current)*weight,cap)
        for i in range(4):
            offsets={}
            for s,kneeAngle in targetAngles.items():
                h,k,f=(pos(n+'_'+s) for n in ('thigh','calf','foot'))
                r1=(h-k).length;r2=(k-f).length
                delta=h-targets[s]
                targetD2=r1*r1+r2*r2-2*r1*r2*math.cos(math.radians(kneeAngle))
                offsets[s]=math.sqrt(max(.035,targetD2-flat(delta).length_squared))-delta.z
            hipLine=flat(pos('thigh_l')-pos('thigh_r'))
            rise=max(-.05,min(.05,(offsets['l']+offsets['r'])*.5))
            roll=max(-9,min(9,math.degrees(math.atan2(offsets['l']-offsets['r'],hipLine.length))))
            move('pelvis',up*rise)
            wheel('pelvis',hipLine.cross(up).normalized(),roll)
    for s in 'lr':
        foots[s]=go('thigh_'+s,'calf_'+s,'foot_'+s,targets[s],poles[s],desireds[s])
    return release,load,calm,foots
measured_before=None
for i in range(3):
    lower_pose(0,1)
    measured={s:boot_probe(s) for s in 'lr'}
    if measured_before is None:measured_before=measured
    for s,(heel,toePart) in measured.items():
        if i<2:
            pitch=math.degrees(math.atan2(toePart[0]-heel[0],toePart[1]-heel[1]))
            corrections[s][0]+=max(-11,min(11,pitch))
        else:
            corrections[s][1]=max(-.045,min(.045,.086-min(heel[0],toePart[0])))
print('ACTUAL_MESH_BOOT_CAL',measured_before,corrections)
for key,pct,gscale in [('01-ready',0,1),('03-contact',.37,.949)]:
    release,load,calm,foots=lower_pose(pct,gscale)
    shoulders=(pos('upperarm_l')+pos('upperarm_r'))*.5-pos('spine_01')
    actual=math.degrees(math.atan2(shoulders.dot(forward),shoulders.dot(up)))
    want=8+13*load+4*release
    wheel('spine_01',up.cross(forward),max(-27,min(27,want-actual)))
    wheel('spine_03',up,sign*(-13*calm+19*release)+.19*43*calm)
    hL=pos('upperarm_l'); handBefore=pos('hand_l')
    settled=max(1-ramp(pct,.015,.22),ramp(pct,.73,.98))
    if settled>.0001:
        arm=handBefore-hL
        outward=flat(hL-pos('upperarm_r')).normalized()
        aim=(-up+.07*forward+.09*outward).normalized()
        turn('upperarm_l',limited(arm.rotation_difference(aim),21*settled))
    handAfter=pos('hand_l')
    side=(pos('upperarm_r')-pos('upperarm_l')).normalized()
    if release>.0002:
        n,m,e=(x+'_l' for x in ('upperarm','lowerarm','hand'))
        w=.42*release
        delta=forward*(.258-.385*release)-up*(.202+.035*release)-side*.10
        pp=pos(m)-pos(n)-side*(.10*w)-up*(.05*w)
        go(n,m,e,pos(e).lerp(pos(n)+delta,w),pp,bounds=(55,151))
    target=Vector((.12,-1.56,1.47-.20*(.28+.10*release)))
    directionAim=target-pos('head')
    directionAim-=up*(max(0,directionAim.z+flat(directionAim).length*.08)*calm)
    correction=(rot('head')@faceLocal).rotation_difference(directionAim.normalized())
    turn('head',limited(correction,33+24*calm))
    palm=pos(hand)+rot(hand)@bladeOffset
    direction=rot(hand)@bladeLocal
    grip=Matrix.Translation(palm)@up.rotation_difference(direction).to_matrix().to_4x4()
    for o,m in props.items():o.matrix_world=grip@m
    evaluated=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());ms=evaluated.to_mesh()
    localz={}
    for s in ('l','r'):
        a=pos('foot_'+s);b=pos('ball_'+s)
        near=[]
        for vert in ms.vertices:
            v=evaluated.matrix_world@vert.co
            if min((v.xy-a.xy).length,(v.xy-b.xy).length)<.135 and v.z<a.z:near.append(v.z)
        localz[s]=min(near) if near else None
    evaluated.to_mesh_clear()
    footAim={s:math.degrees(flat(pos('ball_'+s)-pos('foot_'+s)).angle(forward if s=='l' else screen)) for s in 'lr'}
    bodyAcross=flat(pos('upperarm_l')-pos('upperarm_r')).normalized()
    chestNormal=up.cross(bodyAcross).normalized()
    if chestNormal.dot(forward)<0:chestNormal=-chestNormal
    headError=math.degrees((rot('head')@faceLocal).angle(directionAim.normalized()))
    report[key]={'boot_edit':bootEdit,'left_hand_delta':list(handAfter-handBefore),'heel_toe_z':{s:boot_probe(s) for s in 'lr'},'head_error_deg':headError,'body_open_deg':math.degrees(chestNormal.angle(forward)), 'aim_error_deg':footAim,'feet':foots,'sole_z':localz,'foot_span_mm':1000*flat(pos('foot_l')-pos('foot_r')).length,
                 'hand_r_forward':pos('hand_r').dot(forward),'hip_forward':pos('pelvis').dot(forward),
                 'blade_base':list(palm),'blade_direction':list(direction),'hip':list(pos('pelvis'))}
    scene.render.filepath=str(out/(key+'.png'))
    bpy.ops.render.render(write_still=True)
    if key=='01-ready':
        saved=(cam.location.copy(),cam.rotation_euler.copy(),cam.data.ortho_scale)
        ankle=pos('foot_r');look=ankle+Vector((0,-.045,-.061))
        cam.location=look+Vector((-1.4,-.31,1.8))
        cam.data.ortho_scale=.55
        point(cam,look)
        scene.render.filepath=str(out/'02-boot-close.png')
        bpy.ops.render.render(write_still=True)
        cam.location,cam.rotation_euler,cam.data.ortho_scale=saved
(out/'rig-preview.json').write_text(json.dumps(report,indent=2))
