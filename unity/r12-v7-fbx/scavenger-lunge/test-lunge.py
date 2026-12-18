import json, math
from pathlib import Path
from itertools import product
p=Path(__file__).resolve().parent
dados=json.loads((p/'foe-frames.json').read_text())
def add(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,x):return tuple(y*x for y in a)
def length(a):return math.hypot(*a)
def unit(a):return mul(a,1/length(a))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def horizontal(a):return a[:2]+(0.0,)
def smooth(x):
 x=min(1,max(0,x));return x*x*(3-2*x)
def u(t,a,b):return min(1,max(0,(t-a)/(b-a)))
def bump(t,a,b):
 k=u(t,a,b); return 16*k*k*(1-k)*(1-k)
def plan(h,k,f,a,b):
 d=sub(f,h); n=length(d)
 if not abs(a-b)+.00005<n<a+b-.00005:return None
 unitd=unit(d); pole=sub(sub(k,h),mul(unitd,dot(sub(k,h),unitd)))
 if length(pole)<1e-5:return None
 along=(a*a-b*b+n*n)/(2*n);bend=math.sqrt(max(0,a*a-along*along))
 return add(add(h,mul(unitd,along)),mul(unit(pole),bend))
idle=dados['Idle'][0]
forward=unit(horizontal(add(sub(idle['Toe.L'],idle['Foot.L']),sub(idle['Toe.R'],idle['Foot.R']))))
first=max('LR',key=lambda s:dot(idle['Foot.'+s],forward))
contact=[]
for anim in ['ClawAttack','HeavyAttack']:
 table=[]
 for i,fr in enumerate(dados[anim]):
  p1=i/120
  step=smooth(u(p1,.075,.335))*(1-smooth(u(p1,.63,.955)))
  lift=.108*bump(p1,.075,.335)+.074*bump(p1,.63,.955)
  body=smooth(u(p1,.10,.37))*(1-smooth(u(p1,.48,.95)))
  rise=-.098*body
  advance=.23*body
  stageshift=add(mul(forward,advance),(0,0,rise))
  stride=.35*step
  frontshift=add(mul(forward,stride),(0,0,lift))
  def solver(scale):
   plans={}
   for s in 'LR':
    f0=idle['Foot.'+s]
    h,k,f=(fr[x+'.'+s] for x in ('Thigh','Shin','Foot'))
    upper=length(sub(h,k));lower=length(sub(f,k))
    dst=add(f0,mul(frontshift,scale)) if s==first else f0
    hip=add(h,mul(stageshift,scale))
    newKnee=plan(hip,k,dst,upper,lower)
    if newKnee is None:return
    err=max(abs(length(sub(hip,newKnee))-upper), abs(length(sub(dst,newKnee))-lower))
    plans[s]=(dst,err)
   return plans
  lo=1;plans=solver(lo)
  if plans is None:
   lo,hi=0,1
   for _ in range(9):
    mid=(lo+hi)/2
    if solver(mid) is not None:lo=mid
    else:hi=mid
   plans=solver(lo)
  assert plans,(anim,i)
  rear='R' if first=='L' else 'L'
  assert length(sub(plans[rear][0],idle['Foot.'+rear]))==0
  assert max(x[1] for x in plans.values())<1e-8
  table.append((lo,lo*advance,lo*stride,lo*lift))
  if i==round(.37*120):contact.append((anim,table[-1]))
 assert table[-1][1:]==(0,0,0),table[-1]
 print(anim,'lead foot',first,'min factor',round(min(x[0] for x in table),3),'front lift max',round(max(x[3] for x in table),3))
for anim,(_,advance,stride,lift) in contact:
 print(anim,'contact: body',round(advance,3),'stride',round(stride,3),'lift',lift)
 assert advance>.12 and stride>.21 and lift==0
print('PASS: parked rear foot, swing and planted contact, both clips return to anchors')
