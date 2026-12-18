from pathlib import Path
import math,json
p=Path(__file__).resolve().parent
old=(p.parent/'field-impact-v4'/'FieldImpactDuel.cs').read_text()
s=(p/'FieldHitDuel.cs').read_text()
def seg(v,a,b):
 i=v.index(a);j=v.index(b,i+len(a));return v[i:j]
assert seg(old,'        void SampleSurvivor','        void LateUpdate')==seg(s,'        void SampleSurvivor','        void LateUpdate')
assert seg(old,'        void SoftenHeroSupport','        void ApplyFoeStep')==seg(s,'        void SoftenHeroSupport','        void ApplyFoeStep')
assert seg(old,'        bool PlayerTurn','        void SampleSurvivor')==seg(s,'        bool PlayerTurn','        void SampleSurvivor')
assert 'if(!heroAttacks||!evt.Hit){ClearHitArt();return;}' in s
assert 'damage=evt.Amount;' in s and 'pos=tipPath[first+i]' in s
assert 'arc.SetPosition(i,q*q*a' not in s
assert 'else if(heroAttacks&&evt.Hit&&p>=TurnDuel.Contact)' in s
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
idx=pre.index('a=[foe_step')
exec(pre[:idx].replace('p=Path(__file__).resolve().parent.parent/"field-impact"','p=Path(__file__).resolve().parent.parent/"field-impact"'))
away=mul(axis,-1)
def Fscaled(row,n):return mul(F(row,n),factor)
def recovery(t,combo):
 row=foe['HitReact'][round(t*100)]
 leftBack=dot(sub(seed['L'][2],seed['R'][2]),away)>0
 front='R' if leftBack else 'L'
 rear='L' if leftBack else 'R'
 step=smooth(u(t,.05,.43))*(1-smooth(u(t,.64,.98)))
 lift=.055*bump(u(t,.05,.43))+.044*bump(u(t,.64,.98))
 follow=smooth(u(t,.045,.43))*(1-smooth(u(t,.63,.99)))
 stride=(.26 if combo else .21)*step
 advance=(.175 if combo else .135)*follow
 offset=add(mul(away,advance),(0,0,-.018*follow))
 foot=add(mul(away,stride),(0,0,lift))
 for a in [1,.8,.6,.4,.2]:
  per={}
  for k in 'LR':
   h,j,f=(Fscaled(row,n+'.'+k) for n in ('Thigh','Shin','Foot'))
   raw=add(h,mul(offset,a))
   dest=add(seed[k][2],mul(foot,a)) if k==rear else seed[k][2]
   knee=goal(raw,dest,length(sub(j,h)),length(sub(f,j)),poles[k])
   if not knee:break
   before=quat(sub(j,h),sub(knee,raw));after=quat(qrot(before,sub(f,j)),sub(dest,knee))
   ank=qangle(qm(qm(after,before),Q(row,'Foot.'+k)),Q(base,'Foot.'+k))
   ang=kin(raw,knee,dest)
   if ank>37 or not max(74,k0[k]-34)<=ang<=min(168,k0[k]+25):break
   per[k]=(dest,ang,ank)
  if len(per)==2:
   assert per[front][0]==seed[front][2]
   return a,advance*a,stride*a,per[front][2],per[rear][2]
for combo in (False,True):
 result=[recovery(i/100,combo) for i in range(101)]
 assert all(result),[i for i in range(101) if result[i] is None]
 assert max(x[1] for x in result)>=.10 and max(x[2] for x in result)>=.15
 assert result[0][1:3]==result[-1][1:3]==(0,0)
 print('combo',combo,'additional displacement cm',round(max(x[1] for x in result)*100,1),'recovery step cm',round(max(x[2] for x in result)*100,1), 'max ankle angle', round(max(max(x[3:]) for x in result),1))
print('PASS: V4 player motion and HP logic identical, no effects on misses, projected recoil checked across 202 frames.')
