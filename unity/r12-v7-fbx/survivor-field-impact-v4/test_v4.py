import math,json
from pathlib import Path
from collections import defaultdict
p=Path(__file__).resolve().parent.parent/"field-impact"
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
foe=json.loads((p/'Scavenger.json').read_text())
hero=json.loads((p/'Survivor_Field.json').read_text())
def F(row,n):return row[n][0]
def Q(row,n):return row[n][1]
# Restore the calibration scale used by the Unity scene. Horizontal fit is a rotation/translation.
base=foe['Idle'][0]
factor=1.6373/(F(base,'Head')[2]-(F(base,'Toe.L')[2]+F(base,'Toe.R')[2])*.5)
seed={s:tuple(mul(F(base,k+'.'+s),factor) for k in ('Thigh','Shin','Foot')) for s in 'LR'}
poles={s:unit(planar(sub(k,h),unit(sub(f,h)))) for s,(h,k,f) in seed.items()}
k0={s:kin(*x) for s,x in seed.items()}
axis=unit(horiz(add(sub(F(base,'Toe.L'),F(base,'Foot.L')),sub(F(base,'Toe.R'),F(base,'Foot.R')))))
leadleg=max('LR',key=lambda s:dot(seed[s][2],axis))
def foe_step(t,stride,body_dist):
 o=u(t,.075,.335);b=u(t,.63,.955)
 lead=smooth(o)*(1-smooth(b))
 lift=.077*bump(o)+.054*bump(b)
 body=smooth(u(t,.10,.37))*(1-smooth(u(t,.48,.95)))
 swing=add(mul(axis,stride*lead),(0,0,lift)); drive=add(mul(axis,body_dist*body),(0,0,-.095*body))
 def solve(scale):
  row=[]
  for s,(h,k,f) in seed.items():
   hip=add(h,mul(drive,scale));rawK=add(k,mul(drive,scale));rawF=add(f,mul(drive,scale))
   ankle=add(f,mul(swing,scale)) if s==leadleg else f
   knee=goal(hip,ankle,length(sub(k,h)),length(sub(f,k)),poles[s])
   if knee is None:return
   q1=quat(sub(rawK,hip),sub(knee,hip));q2=quat(qrot(q1,sub(rawF,rawK)),sub(ankle,knee))
   twist=qangle(qm(qm(q2,q1),Q(base,'Foot.'+s)),Q(base,'Foot.'+s))
   a=kin(hip,knee,ankle)
   if not max(74,k0[s]-34)<=a<=min(168,k0[s]+25) or twist>37:return
   row.append((a,twist))
  return row
 scale=1
 if not solve(scale):
  scale,hi=0,1
  for i in range(9):
   mid=(scale+hi)*.5
   if solve(mid):scale=mid
   else:hi=mid
 r=solve(scale)
 assert r is not None
 return scale,stride*lead*scale,body_dist*body*scale,max(q for _,q in r),lift*scale

def claw(t):
 if t<=.37:return t*.28/.37
 if t<=.54:return .28+.19*u(t,.37,.54)
 return .47+.53*u(t,.54,1)
a=[foe_step(i/100,.255,.16) for i in range(101)]
b=[foe_step(i/100,.302,.181) for i in range(101)]
before=a[37][1];after=b[37][1]
assert after>before+.02,(before,after)
assert b[37][-1]==0 and max(z[3] for z in b)<=37
assert b[-1][1]==0 and b[-1][2]==0
cl=foe['ClawAttack']
def reach(i):
 return dot(sub(F(cl[i],'Claws.L'),F(cl[i],'Pelvis')),axis)*factor
oldcl=reach(37);newcl=reach(round(claw(.37)*100))
assert newcl>oldcl+.15,(oldcl,newcl)
print('Scavenger step on impact cm',round(before*100,1),round(after*100,1),'joint twist max',round(max(z[3] for z in b),2),'claw reach vs hip cm',round(oldcl*100,1),round(newcl*100,1))
def aa(axis,degrees):
 half=math.radians(degrees)*.5
 return (math.cos(half),*mul(unit(axis),math.sin(half)))
def signed(a,b):
 return math.degrees(math.atan2(cross(unit(a),unit(b))[2],dot(unit(a),unit(b))))
def cli(x,l,h):return max(l,min(h,x))
def rotp(x,p,q):return add(p,qrot(q,sub(x,p)))
def simulate(t,r):
 rest=smooth(u(t,.24,.37))*(1-smooth(u(t,.445,.61)))
 if rest<=.0001:return
 hips=smooth(u(t,.205,.35))*(1-smooth(u(t,.45,.62)))
 chest=smooth(u(t,.275,.38))*(1-smooth(u(t,.445,.64)))
 lift=smooth(u(t,.24,.36))*(1-smooth(u(t,.45,.61)))
 legs={s:tuple(F(r,k+'_'+s) for k in ('thigh','calf','foot')) for s in 'lr'}
 h,k,f=legs['r'];bef=kin(h,k,f);flex=min(4,max(0,bef-156))*rest
 toe=F(r,'ball_r');fw=unit(horiz(sub(toe,f)));ax=unit(cross((0,0,1),fw))
 face=signed(fw,(1,0,0));pol=1 if face>=0 else -1
 rot=qm(aa((0,0,1),cli(face,-16,16)*lift),aa(ax,16*lift))
 ankle=rotp(f,toe,rot)
 assert length(sub(add(ankle,qrot(rot,sub(toe,f))),toe))<1e-8
 A,B=length(sub(h,k)),length(sub(k,f)); dist2=A*A+B*B-2*A*B*math.cos(math.radians(bef-flex))
 pivot=F(r,'pelvis')
 for amount in (1,.75,.5,.25):
  qhip=aa((0,0,1),pol*9*hips*amount)
  rh=rotp(h,pivot,qhip)
  sq=dist2-length(horiz(sub(rh,ankle)))**2
  if sq<=0:continue
  adjust=cli(math.sqrt(sq)-(rh[2]-ankle[2]),-.033,.043)
  out={}
  for s,(o,k0,f0) in legs.items():
   ho,ko,fo=[add(rotp(x,pivot,qhip),(0,0,adjust)) for x in (o,k0,f0)]
   pole=unit(planar(sub(k0,o),unit(sub(f0,o))));angle0=kin(o,k0,f0)
   target=ankle if s=='r' else f0
   goalrot=rot if s=='r' else (1,0,0,0)
   knee=goal(ho,target,length(sub(k0,o)),length(sub(f0,k0)),pole)
   if knee is None:break
   angle1=kin(ho,knee,target)
   q1=quat(sub(ko,ho),sub(knee,ho));q2=quat(qrot(q1,sub(fo,ko)),sub(target,knee))
   if not max(74,angle0-34)<=angle1<=min(178,angle0+25) or qangle(qm(qm(q2,q1),qhip),goalrot)>37:break
   out[s]=(angle0,angle1)
  if len(out)==2:break
 else:return
 spine=F(r,'spine_01'); upper=F(r,'upperarm_r'); fore=F(r,'lowerarm_r'); wrist=F(r,'hand_r');qW=Q(r,'hand_r')
 reachA,reachB=length(sub(fore,upper)),length(sub(wrist,fore))
 for deg in (13*chest,9.75*chest,6.5*chest,3.25*chest):
  q=aa((0,0,1),pol*deg)
  head,elbow,played=[rotp(x,spine,q) for x in (upper,fore,wrist)]
  span=length(sub(wrist,head))
  if not abs(reachA-reachB)+.004<span<reachA+reachB-.001:continue
  k=goal(head,wrist,reachA,reachB,sub(elbow,head))
  if k is None:continue
  A=quat(sub(elbow,head),sub(k,head));B=quat(qrot(A,sub(played,elbow)),sub(wrist,k))
  angA=qangle((1,0,0,0),A);angB=qangle((1,0,0,0),B)
  newQ=qm(qm(qm(B,A),q),qW)
  if angA>19 or angB>26 or qangle(newQ,qW)>28:continue
  end=add(k,qrot(B,qrot(A,sub(played,elbow))))
  assert length(sub(end,wrist))<.0001
  break
 else:deg=0
 return (round(1000*(ankle[2]-f[2]),2),round(abs(cli(face,-16,16)*lift),2),round(9*hips*amount,2),round(deg,2),*out['r'],round(adjust*1000,1))
n=0;ok=0;at=[]
for name,rows in hero.items():
 if name=='Quiet':continue
 for i,r in enumerate(rows):
  if not 24<i<61:continue
  n+=1
  res=simulate(i/100,r)
  if res:
   ok+=1
  if i==37:at.append((name,res))
for a in at:print(a)
assert all(row and row[0]>28 and row[1]>10 and row[2]>4 and row[3]>2 for _,row in at)
assert ok>=n*.93,(ok,n)
print('PASS: all six authored contacts; ankle up, toe anchor fixed, pelvis/chest turn and wrist target retained.',ok,n)
