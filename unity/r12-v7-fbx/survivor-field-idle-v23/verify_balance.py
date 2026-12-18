import re
from pathlib import Path
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-idle'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
block=seg(s,'        void AddHeroBalance','        static void Pose')
assert 'Finish' not in block
assert 'left.point=' not in block and 'right.point=' not in block
assert 'AddHeroBalance(heroAttacks?GuardEnvelope(p):1f);\n            if(heroAttacks)SoftenHeroSupport(p);' in s
assert 'ClearHeroBalance();\n            ClearHeroIdle();\n            SampleSurvivor' in s
assert 'ЭФФЕКТ УДАРА V2.3' in s
for a,b in [('        bool PlayerTurn','        void ClearHeroIdle'),('        void ClearHitArt','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
var = re.search(r'direction\*\(sway\*([.\d]+)f\)-Vector3.up\*\(([.\d]+)f\+sink\*([.\d]+)f\)',block)
side,down,extra=map(float,var.groups())
cy=re.search(r'float sway=Mathf.Sin\(seconds\*([.\d]+)f\+([.\d]+)f\);',block)
hz,start=map(float,cy.groups())
br=re.search(r'float sink=.5f\+\.5f\*Breath\(seconds\+([.\d]+)f,([.\d]+)f,([.\d]+)f\)',block)
delay,cycle,part=map(float,br.groups())
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
def guard(x):return max(1-smooth(u(x,0,.14)),smooth(u(x,.82,1)))
def balance(r,amount,t):
 if amount<=.0001:return (0,0,(0,0))
 rh,rk,rf=(F(r,b+'_r') for b in ('thigh','calf','foot'))
 lh,lk,lf=(F(r,b+'_l') for b in ('thigh','calf','foot'))
 direction=unit(horiz(sub(lf,rf)))
 q=((t+delay)%cycle)/cycle
 breath=-1+2*smooth(q/part) if q<part else 1-2*smooth((q-part)/(1-part))
 off=mul(add(mul(direction,side*math.sin(t*hz+start)),(0,0,-(down+extra*(.5+.5*breath)))),amount)
 for a in (1,.65,.3):
  result=[]
  for key,(h,k,f) in [('r',(rh,rk,rf)),('l',(lh,lk,lf))]:
   offset=mul(off,a);hip,rawK,rawF=map(lambda x:add(x,offset),(h,k,f))
   pole=unit(planar(sub(k,h),unit(sub(f,h))));bend=kin(h,k,f)
   knee=goal(hip,f,length(sub(k,h)),length(sub(f,k)),pole)
   if not knee:break
   ang=kin(hip,knee,f)
   a1=quat(sub(rawK,hip),sub(knee,hip))
   a2=quat(qrot(a1,sub(rawF,rawK)),sub(f,knee))
   if not max(74,bend-34)<=ang<=min(178,bend+25) or qangle(qm(a2,a1),(1,0,0,0))>37:break
   foot=add(knee,qrot(a2,qrot(a1,sub(rawF,rawK))))
   toe=add(foot,sub(F(r,'ball_'+key),f))
   assert length(sub(foot,f))<.00001
   assert length(sub(toe,F(r,'ball_'+key)))<.00001
   result.append(ang-bend)
  if len(result)==2:return (length(horiz(offset)),-offset[2],result)
 return None
steady=[]
for i in range(601):
 t=i/30
 r=hero['Quiet'][round(t%3.52/3.52*100)]
 b=balance(r,1,t)
 assert b
 steady.append(b)
assert max(b[0] for b in steady)<.023
for k in (0,1):
 vals=[b[2][k] for b in steady]
 print('knee deltas range degrees',min(vals),max(vals))
 assert max(vals)-min(vals)>1 and max(map(abs,vals))<10
for name,rows in hero.items():
 if name=='Quiet':continue
 for i,r in enumerate(rows):
  if 14<=i<=82:assert balance(r,guard(i/100),.8+i/100)==(0,0,(0,0))
  else:
   for t in (0,.8,1.9,3.8):
    b=balance(r,guard(i/100),t+i/100)
    if b: assert max(map(abs,b[2]))<10
print('PASS: 601 idle samples, both forefeet and ankles anchored; zero added balance from 14% to 82% of all six attacks.')
