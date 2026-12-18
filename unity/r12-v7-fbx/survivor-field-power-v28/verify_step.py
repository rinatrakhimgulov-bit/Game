from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-power-v27'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void AddHeroBalance'),('        void ClearHitArt','        static float HeroHitEnvelope'),('        void UpdateEnemyHitArt','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'ЭФФЕКТ УДАРА V2.8' in s
assert 'bool heroTakesHit=foeAttacks&&evt.Hit&&p>=TurnDuel.Contact;' in s
assert 'if(heroTakesHit&&away.sqrMagnitude>.1f)' in s
assert 'left.point=leftAnchor+(rightBack?Vector3.zero:recoveryFoot*gain);' in s
assert 'right.point=rightAnchor+(rightBack?recoveryFoot*gain:Vector3.zero);' in s
logic=seg(s,'                float stepTime','            AddHeroBalance(heroAttacks?GuardEnvelope')
m=re.search(r'recoveryFoot=away\*\(\(heavyHit\?([.\d]+)f:([.\d]+)f\)\*step\)',logic)
heavy,light=map(float,m.groups())
m=re.search(r'hitOffset\+=away\*\(\(heavyHit\?([.\d]+)f:([.\d]+)f\)\*follow\)',logic)
drheavy,drlight=map(float,m.groups())
assert '(.043f:.033f)' not in s
for a in ('.09f,.48f','.64f,.99f','.12f,.47f','.61f,1f'):
 assert a in logic
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
src=(p.parent/'field-idle-v24'/'verify_balance.py').read_text()
src=src[src.index('def guard('):src.index('steady=[]')]
src=src.replace('def balance(r,amount,t):','def balance(r,amount,t,impact,stepFoot):').replace('off=add(lateral,(0,0,y))','off=add(add(lateral,(0,0,y)),impact)')
src=src.replace('   offset=mul(off,a);','   resting=f\n   if key=="r":f=add(f,mul(stepFoot,a))\n   offset=mul(off,a);')
src=src.replace('map(lambda x:add(x,offset),(h,k,f))','map(lambda x:add(x,offset),(h,k,resting))')
src=src.replace('sub(F(r,\'ball_\'+key),f)','sub(F(r,\'ball_\'+key),resting)')
src=src.replace("assert length(sub(toe,F(r,'ball_'+key)))<.00001","assert length(sub(toe,add(F(r,'ball_'+key),mul(stepFoot,a) if key=='r' else (0,0,0))))<.00001")
src=src.replace('length(sub(f,k)),pole','length(sub(resting,k)),pole')
src=src.replace('unit(sub(f,h))));bend=kin(h,k,f)','unit(sub(resting,h))));bend=kin(h,k,resting)')
src=src.replace('return (length(horiz(offset)),-offset[2],result)','return (a,result)')
src=src.replace(' for a in (1,.65,.3):',' def fit(a):')
src=src.rstrip().removesuffix(' return None')+'\n'
src+="""
 if fit(1):return fit(1)
 low=-1;high=1
 for probe in (.65,.3,0):
  if fit(probe):low=probe;break
  high=probe
 if low<0:return
 for i in range(8):
  mid=(low+high)/2
  if fit(mid):low=mid
  else:high=mid
 return fit(low)
"""
exec(src)
def env(q):
 if q<.37:return 0
 return (.78+.22*smooth(u(q,.37,.443)))*(1-smooth(u(q,.50,.80)))
for combo,dist,dr in ((False,light,drlight),(True,heavy,drheavy)):
 phases=[]
 for i in range(101):
  q=i/100;tt=u(q,.37,1)
  a=u(tt,.09,.48);b=u(tt,.64,.99)
  step=smooth(a)*(1-smooth(b))
  foot=(-dist*step,0,.043*bump(a)+.039*bump(b))
  follow=smooth(u(tt,.12,.47))*(1-smooth(u(tt,.61,1)))
  body=(-(dr*follow+(.040 if combo else .030)*env(q)),0,-(.012*follow+.048*step*step+.010*env(q)))
  worst=1.
  for t0 in (0,.8,1.8,2.7,3.8):
   t=t0+q*.76;r0=hero['Quiet'][round(t%3.52/3.52*100)]
   result=balance(r0,1,t,body,foot)
   assert result is not None, (combo,q,t)
   scale,knees=result
   assert max(map(abs,knees))<34.00001,(combo,q,scale,knees)
   worst=min(worst,scale)
  phases.append((-foot[0]*worst,foot[2]*worst,-body[0]*worst,worst))
 assert phases[-1][:3]==(0,0,0) and phases[36][:3]==(0,0,0)
 assert max(x[0] for x in phases)>=.16 and max(x[1] for x in phases)>=.037
 assert max(abs(x[0]-y[0]) for x,y in zip(phases,phases[1:]))<.025 and min(x[3] for x in phases)>.8
 print('combo',combo,'step, lift, body retreat in cm',[round(max(x[j] for x in phases)*100,1) for j in (0,1,2)],'min IK scale',min(x[3] for x in phases))
print('PASS: 1010 sampled poses; only rear foot moves; front toe planted; red/blue and authored attacks unchanged.')
