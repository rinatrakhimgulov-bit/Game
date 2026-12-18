import json,math,os,sys
from pathlib import Path
p=Path(__file__).resolve().parent
data=json.loads((p.parent/'unity-duel-upright/hero-frames.json').read_text())
def add(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,x):return tuple(y*x for y in a)
def length(a):return math.hypot(*a)
def unit(a):return mul(a,1/length(a))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def planar(v,n):return sub(v,mul(n,dot(v,n)))
def horiz(v):return v[:2]+(0.0,)
def angle(a,b):return math.degrees(math.acos(max(-1,min(1,dot(unit(a),unit(b))))))
def quat(a,b):
 x,y=unit(a),unit(b);c=cross(x,y);d=1+dot(x,y)
 if d<1e-8:
  axes=[(1,0,0),(0,1,0),(0,0,1)]
  u=unit(cross(x,min(axes,key=lambda a:abs(dot(x,a)))))
  return (0,*u)
 return unit((d,*c))
def qm(a,b):
 w,*v=a;x,*y=b
 return (w*x-dot(v,y),*add(add(mul(y,w),mul(v,x)),cross(v,y)))
def qrot(q,x):
 w,*v=q
 return qm(qm(q,(0,*x)),(w,*mul(v,-1)))[1:]
def qangle(a,b):return math.degrees(2*math.acos(min(1,abs(dot(unit(a),unit(b))))))
def clamp(x,a,b):return max(a,min(b,x))
def kin(hip,knee,ankle):
 return angle(sub(hip,knee),sub(ankle,knee))
def smooth(x):return x*x*(3-2*x)
def u(t,a,b):return min(1,max(0,(t-a)/(b-a)))
def bump(x):return 16*x*x*(1-x)*(1-x)
def goal(hip,f,a,b,rawpole):
 d=sub(f,hip);n=length(d)
 if not abs(a-b)+.00005<n<a+b-.00005:return
 n0=unit(d);v=planar(rawpole,n0)
 if length(v)<1e-5:return
 along=(a*a-b*b+n*n)/(2*n)
 return add(add(hip,mul(n0,along)),mul(unit(v),math.sqrt(max(0,a*a-along*along))))
base=data['CenterSlash'][0]
def leg(frame,s):return tuple(frame[k+s] for k in ('thigh_','calf_','foot_'))
poles={};k0={}
for s in 'lr':
 h,k,f=leg(base,s);poles[s]=unit(planar(sub(k,h),unit(sub(f,h))));k0[s]=kin(h,k,f)
forward=unit(horiz(add(sub(base['ball_l'],base['foot_l']),sub(base['ball_r'],base['foot_r']))))
first=max('lr',key=lambda s:dot(base['foot_'+s],forward))
def toe_yaw(s):
    rear='r' if first=='l' else 'l'
    toe=unit(horiz(sub(base['ball_'+s],base['foot_'+s])))
    front=add(base['foot_'+first],mul(forward,-.055))
    support=add(base['foot_'+rear],mul(forward,.09))
    target=forward if s==first else unit(horiz(sub(front,support)))
    full=math.degrees(math.atan2(cross(toe,target)[2],dot(toe,target)))
    cap=26 if s==first else 19
    return max(-cap,min(cap,full))
def yaw_q(deg):
    a=math.radians(deg)*.5
    return (math.cos(a),0,0,math.sin(a))
yaws={s:toe_yaw(s) for s in 'lr'}
print('goal toe yaw',yaws)
print('rest flex',k0,'lead',first)
baseline=False
camera=(-1,0,0)
cap=float(os.getenv('CAP','44'))
openHip=float(os.getenv('HIP','43'))
poleFrac=float(os.getenv('POLE','.68'))

firstSide=unit(planar(horiz(sub(base['foot_'+first],base['foot_'+('r' if first=='l' else 'l')])),forward))
spread=add(mul(forward,.061),mul(firstSide,.025))
for new in [True]:
 for anim in ['CenterSlash','CenterSlashCombo']:
  out=[];frames=[];limits=[]
  for i,fr in enumerate(data[anim]+[base]*420):
   t=i/120 if i<=120 else 0
   seconds=(i-121)/60 if i>120 else 2.8+t*.76
   idle=1-max(smooth(u(t,.025,.18)),0) if t<.7 else smooth(u(t,.78,1))
   sway=math.sin(seconds*1.52)*idle
   cross_sway=math.sin(seconds*1.17+.55)*idle
   o=u(t,.055,.325);b=u(t,.63,.955)
   lead=smooth(o)*(1-smooth(b))
   lift=.031*bump(o)+.037*bump(b)
   body=smooth(u(t,.10,.37))*(1-smooth(u(t,.48,.95)))
   advance=.014+.076*(1-body)+.17*body+.006*sway
   stride=.32*lead+.061*(1-lead)
   drop=.008*(1-body)-.074*body-.003*abs(sway)+min(float(os.getenv("LZ","0")),float(os.getenv("RZ","0")))*(1-lead)
   drive=add(add(add(mul(forward,advance),mul(cross((0,0,1),forward),.006*cross_sway)),mul(firstSide,.037*(1-lead))),(0,0,drop))
   swing=add(add(mul(forward,.32*lead),mul(spread,(1-lead))),(0,0,lift))
   def solve(scale):
    row=[]
    right=sub(base['upperarm_r'],base['upperarm_l'])
    sign=1 if dot(cross((0,0,1),right),forward)>=0 else -1
    turn=smooth(u(t,.23,.37))*(1-smooth(u(t,.445,.69)))
    yaw=math.radians((sign*15*turn-openHip*(1-lead))*scale)
    qa=(math.cos(yaw/2),0,0,math.sin(yaw/2))
    roll=math.radians(float(os.getenv('ROLL','-2'))*(1-lead)*scale)*.5
    lateral=unit(horiz(sub(base['thigh_l'],base['thigh_r'])))
    rollAxis=unit(cross(lateral,(0,0,-1)))
    qRoll=(math.cos(roll),*mul(rollAxis,math.sin(roll)))
    qa=qm(qRoll,qa)
    center=base['pelvis']; root=mul(drive,scale)
    def world(v):return add(add(center,qrot(qa,sub(v,center))),root)
    targets={}
    for s in 'lr':
     neutral=add(base['foot_'+s],mul(forward,-.055 if s==first else .09))
     ankle=add(neutral,mul(swing,scale)) if s==first else neutral
     if s!=first:
      ankle=sub(ankle,mul(add(mul(firstSide,.035),mul(forward,.003)),1-lead))
     targets[s]=add(ankle,(0,0,float(os.getenv("LZ" if s==first else "RZ","0"))*(1-lead)))
    weight=smooth(1-lead)
    if weight>.0001:
     ang_targets={}
     for s,goal_angle,angle_cap in [('l',153,167.5),('r',175.5,167.5+8.5*weight)]:
      h,k,f=leg(base,s);a0=length(sub(k,h));b0=length(sub(f,k))
      d2=length(sub(world(h),targets[s]))**2
      current=math.degrees(math.acos(clamp((a0*a0+b0*b0-d2)/(2*a0*b0),-1,1)))
      ang_targets[s]=min(current+(goal_angle-current)*weight,angle_cap)
     for it in range(4):
      d={}
      for s,angle in ang_targets.items():
       h,k,f=leg(base,s)
       a0=length(sub(k,h));b0=length(sub(f,k))
       v=sub(world(h),targets[s])
       d2=a0*a0+b0*b0-2*a0*b0*math.cos(math.radians(angle))
       d[s]=math.sqrt(max(.035,d2-length(horiz(v))**2))-v[2]
      hip=horiz(sub(world(base['thigh_l']),world(base['thigh_r'])))
      root=add(root,(0,0,clamp((d['l']+d['r'])*.5,-.05,.05)))
      tilt=math.radians(clamp(math.degrees(math.atan2(d['l']-d['r'],length(hip))),-9,9))*.5
      axis=unit(cross(hip,(0,0,1)))
      qa=qm((math.cos(tilt),*mul(axis,math.sin(tilt))),qa)
    for s in 'lr':
     h,k,f=leg(base,s)
     hip,rawK,rawF=map(world,(h,k,f))
     ankle=targets[s]
     yawFoot=yaws[s]
     if s==first:
      toe=unit(horiz(sub(base['ball_'+s],base['foot_'+s])))
      relax=clamp(deg:=math.degrees(math.atan2(cross(toe,forward)[2],dot(toe,forward))),-30,30)
      yawFoot+=(relax-yawFoot)*(1-lead)
     else:
      toe=unit(horiz(sub(base['ball_'+s],base['foot_'+s])))
      supportTarget=camera
      existing=math.degrees(math.atan2(cross(toe,supportTarget)[2],dot(toe,supportTarget)))
      relax=clamp(existing,-cap,cap)
      yawFoot+=(relax-yawFoot)*(1-lead)
     kc=goal(hip,ankle,length(sub(k,h)),length(sub(f,k)),qrot(yaw_q(yawFoot*.68+(16 if s==first else -25)*(1-lead)),poles[s]) if new else sub(rawK,hip))
     if kc is None:return
     q1=quat(sub(rawK,hip),sub(kc,hip))
     q2=quat(qrot(q1,sub(rawF,rawK)),sub(ankle,kc))
     axisToe=unit(horiz(qrot(yaw_q(yawFoot),sub(base['ball_'+s],base['foot_'+s]))))
     tilt=math.radians(float(os.getenv("LP" if s==first else "RP","0"))*(1-lead))*.5
     pitchQuat=(math.cos(tilt),*mul(cross((0,0,1),axisToe),math.sin(tilt)))
     ankleTwist=qangle(qm(qm(q2,q1),qm(qa,(base if new else fr)['foot_'+s+'Q'])),qm(pitchQuat,qm(yaw_q(yawFoot),base['foot_'+s+'Q'])))
     ang=kin(hip,kc,ankle)
     po=unit(planar(sub(kc,hip),unit(sub(ankle,hip))))
     bend=dot(po,poles[s])
     if new and (ang<max(74,k0[s]-34) or ang>min(168+(9.5*weight if s=="r" else 0),k0[s]+25) or ankleTwist>37):return
     row.append((ang,ankleTwist,bend))
    return row
   lo=1;ans=solve(lo)
   if ans is None:
    lo,hi=0,1
    for _ in range(9):
     mid=(lo+hi)/2
     if solve(mid) is not None:lo=mid
     else:hi=mid
    ans=solve(lo)
   if ans is None:raise AssertionError((anim,new,i))
   limits.append(lo)
   frames.append((advance*lo,stride*lo,lift*lo,drop*lo))
   out.extend(ans)
  at=round(.37*120)
  print('guarded' if new else 'old',anim,'min/max knee',round(min(x[0] for x in out),1),round(max(x[0] for x in out),1),
        'ankle correction max',round(max(x[1] for x in out),1),'min knee side dot',round(min(x[2] for x in out),3),
        'contact',tuple(round(x,3) for x in frames[at]),'min scale',round(min(limits),3))
  if new:
   assert max(x[1] for x in out)<=37
   assert min(x[2] for x in out)>.5
   assert frames[at][0]>=.16 and frames[at][1]>=.27 and frames[at][2]==0
   assert frames[at][3]>-.083, ("too deep at contact", frames[at][3])
   assert min(f[0] for f in frames[:121])>=.08, "legacy rearward windup returned"
   assert all(f[2]==0 for f in frames[121:]), "idle feet lift"
   assert min(limits)>.84
   a,b=out[0],out[1]
   assert abs(a[0]-153)<.8 and abs(b[0]-175.5)<.8,(a,b)
   print("idle flex degrees, L/R:",round(a[0],1),round(b[0],1))
print('PASS: both FBX clips stay within guarded joint ranges; step lands before contact and returns.')
