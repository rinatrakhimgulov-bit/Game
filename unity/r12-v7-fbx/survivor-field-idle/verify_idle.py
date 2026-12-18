import math,re,sys
from pathlib import Path
import bpy
from mathutils import Quaternion,Vector
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-hit-v21'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
idle=seg(s,'        void AddHeroIdle','        static void Pose')
assert idle.count('TurnWorld(')==9
for a,b in [('        bool PlayerTurn','        void SampleSurvivor'),('        void ClearHitArt','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'Pose(hero,quiet,loop);\n                AddHeroIdle();' in s
assert 'breathing[i]=upperBody[i].localRotation;\n                ClearHeroIdle();\n            }\n            Pose(hero,clip,phase);' in s
assert 'ClearHeroIdle();\n            SampleSurvivor' in s
assert 'ЭФФЕКТ УДАРА V2.2' in s
def A(line):
 m=re.fullmatch(r'\s*TurnWorld\((\w+),(\w+),(.+)\);\s*',line)
 return m.groups()
ops=[A(x) for x in idle.splitlines() if 'TurnWorld(' in x]
for line in idle.splitlines():
 assert not re.search(r'(\.position\s*=|\.localScale\s*=|\.localPosition\s*=)',line)
params=[]
for label in ('inhale','delayed'):
 m=re.search(r'float '+label+r'=Breath\(seconds([+\-.\d]+)f,([.\d]+)f,([.\d]+)f\)',idle)
 params.append(tuple(map(float,m.groups())))
osc=re.search(r'float sway=Mathf.Sin\(seconds\*([.\d]+)f\+([.\d]+)f\)\*([.\d]+)f\+Mathf.Sin\(seconds\*([.\d]+)f\+([.\d]+)f\)\*([.\d]+)f',idle)
a,b,c,d,e,f=map(float,osc.groups())
def smooth(x):return x*x*(3-2*x)
def breath(t,period,part):
 q=t%period/period
 return -1+2*smooth(q/part) if q<part else 1-2*smooth((q-part)/(1-part))
def guard(t):
 u=lambda x:max(0,min(1,x))
 return max(1-smooth(u(t/.14)),smooth(u((t-.82)/.18)))
assert all(guard(i/100)==0 for i in range(14,83))
assert guard(0)==guard(1)==1
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str((p.parent/'new-surv-review'/'Survivor_Field.fbx').resolve()),use_anim=True)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
B=rig.pose.bones
alias=dict(heroSpine='spine_01',heroChestIdle='spine_03',heroNeckIdle='neck_01',heroHeadIdle='head',heroShoulderLIdle='clavicle_l',heroShoulderRIdle='clavicle_r')
def ancestors(b):return {j.name for j in b.parent_recursive}
for key in ('pelvis','thigh_l','thigh_r','foot_l','foot_r','ball_l','ball_r'):
 assert not ({key}|ancestors(B[key])) & set(alias.values()),key
assert 'hand_r' in ancestors(B['Grip_R']) and 'hand_r' in ancestors(B['BladeTip_R'])
action=next(a0 for a0 in bpy.data.actions if a0.name.endswith('|Quiet'))
rig.animation_data.action=action
first,last=action.frame_range
up=Vector((0,0,1)); forward=Vector((1,0,0));lean=up.cross(forward)
axes=dict(lean=lean,forward=forward,up=up)
protected=('pelvis','foot_l','foot_r','ball_l','ball_r')
def pos(k):return (rig.matrix_world@B[k].matrix).translation.copy()
def rot(k):return (rig.matrix_world@B[k].matrix).to_quaternion()
def angle(q):return math.degrees(min(q.angle,2*math.pi-q.angle))
maxima={k:0 for k in ('head','clavicle_l','clavicle_r','Grip_R')}
for i in range(361):
 seconds=i/30
 frame=first+(last-first)*(seconds%3.52/3.52)
 bpy.context.scene.frame_set(int(frame),subframe=frame%1)
 bpy.context.view_layer.update()
 pins={k:pos(k) for k in protected}
 initial={k:pos(k) for k in maxima}
 head=rot('head')
 grip=rot('hand_r').inverted()@(pos('Grip_R')-pos('hand_r'))
 inhale,delayed=[breath(seconds+shift,period,part) for shift,period,part in params]
 sway=math.sin(seconds*a+b)*c+math.sin(seconds*d+e)*f
 for bone,axis,expr in ops:
  deg=eval(expr.replace('f',''),{'__builtins__':{}},dict(inhale=inhale,delayed=delayed,sway=sway))
  bone=B[alias[bone]]
  world=(rig.matrix_world@bone.matrix).to_quaternion()
  j=rig.matrix_world.to_quaternion().inverted()@Quaternion(axes[axis],math.radians(deg))@world
  loc,_,scale=bone.matrix.decompose()
  from mathutils import Matrix
  bone.matrix=Matrix.LocRotScale(loc,j,scale)
  bpy.context.view_layer.update()
 for k,a0 in pins.items():assert (a0-pos(k)).length<.00001
 assert (grip-rot('hand_r').inverted()@(pos('Grip_R')-pos('hand_r'))).length<.00001
 assert angle(rot('head')@head.inverted())<6.0
 for k in maxima:maxima[k]=max(maxima[k],(pos(k)-initial[k]).length)
assert .013<maxima['clavicle_l']<.06,maxima
assert .014<maxima['Grip_R']<.08,maxima
print('PASS: 361 idle samples; feet, pelvis and weapon grip unchanged; head under 6 degrees. Max marker shifts cm', {k:round(x*100,1) for k,x in maxima.items()})
