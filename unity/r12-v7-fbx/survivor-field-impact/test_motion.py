import math,json
from pathlib import Path
from collections import defaultdict
p=Path(__file__).resolve().parent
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
changes=[]
for name,rows in hero.items():
 if name=='Quiet':continue
 for i,r in enumerate(rows):
  t=i/100;mix=smooth(u(t,.295,.37))*(1-smooth(u(t,.405,.535)))
  legs={s:tuple(F(r,k+'_'+s) for k in ('thigh','calf','foot')) for s in 'lr'}
  h,k,f=legs['r'];bef=kin(h,k,f);flex=min(4,max(0,bef-156))*mix
  if flex<.02:continue
  A,B=length(sub(h,k)),length(sub(k,f)); term=A*A+B*B-2*A*B*math.cos(math.radians(bef-flex))-length(horiz(sub(h,f)))**2
  if term<=0:continue
  drop=max(0,min(.014,h[2]-f[2]-math.sqrt(term)))
  if drop<.00005:continue
  out={}
  for s,(h,k,f) in legs.items():
   hip=add(h,(0,0,-drop));pole=unit(planar(sub(k,h),unit(sub(f,h))))
   angle0=kin(h,k,f)
   knee=goal(hip,f,length(sub(k,h)),length(sub(f,k)),pole)
   if knee is None:break
   angle1=kin(hip,knee,f)
   q1=quat(sub(k,h),sub(knee,hip));q2=quat(qrot(q1,sub(f,k)),sub(f,knee))
   if not max(74,angle0-34)<=angle1<=min(178,angle0+25) or qangle(qm(q2,q1),(1,0,0,0))>37:break
   out[s]=(angle0,angle1)
  if len(out)==2:
   delta=out['r'][0]-out['r'][1]
   changes.append((name,i,*out['r'],drop))
   assert .0<delta<=4.001 and out['r'][1]>=155.99
at=[z for z in changes if z[1]==37]
assert len(at)==6,at
print('Survivor contact knee, degrees',[(n,round(a,2),round(b,2),round(d*1000,1)) for n,_,a,b,d in at])
print('Checked 101 enemy frames and',sum(len(r) for n,r in hero.items() if n!='Quiet'),'hero frames; kit does not alter rest pose or foot targets')
