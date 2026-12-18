import re,math
from pathlib import Path
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-idle-v24'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void SampleSurvivor'),('        void UpdateHitArt','        void DrawHitNumber'),('        void RecoilStep','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'ЭФФЕКТ УДАРА V2.5' in s
assert 'bool heroTakesHit=foeAttacks&&evt.Hit&&p>=TurnDuel.Contact;' in s
assert 'if(foeAttacks&&evt.Hit)UpdateEnemyHitArt(evt,p);' in s
assert 'else UpdateHitArt(evt,heroAttacks,p);' in s
assert 'if(heroTakesHit&&recoil>.0001f)ShowHeroRecoil(' in s
red=seg(s,'        void UpdateEnemyHitArt','        void UpdateHitArt')
assert red.index('if(p<hit)return;')<red.index('captured=true;damage=evt.Amount;')
assert 'numberAt=heroHeadIdle?heroHeadIdle.position+Vector3.up*.21f' in red
assert 'foeClawTipL.position' in red and 'foeClawTipR.position' in red and 'arc.SetPosition(i,point)' in red
assert 'new Color(1f,.33f,.20f,opacity)' in red
assert 'e.Amount=Math.Min(hero?EnemyHp:HeroHp,Damage(hero,combo));' in (p.parent/'new-surv-review'/'TurnDuel.cs').read_text()
hit=.37
def ramp(p,a,b):
 t=max(0,min(1,(p-a)/(b-a)))
 return t*t*(3-2*t)
formula=re.search(r'return \(\.70f\+\.30f\*StepRamp\(StepPhase\(p,hit,([.\d]+)f\)\)\)\*\(1f-StepRamp\(StepPhase\(p,([.\d]+)f,([.\d]+)f\)\)\);',s)
end_up,recovery_start,recovery_stop=map(float,formula.groups())
def recoil(z):return 0 if z<hit else (.7+.3*ramp(z,hit,end_up))*(1-ramp(z,recovery_start,recovery_stop))
assert recoil(.369)==0 and .65<recoil(.37)<.8 and recoil(.46)>.97 and recoil(.82)==0
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
src=(p.parent/'field-idle-v24'/'verify_balance.py').read_text()
src=src[src.index('def guard('):src.index('steady=[]')]
src=src.replace('def balance(r,amount,t):','def balance(r,amount,t,impact):').replace('off=add(lateral,(0,0,y))','off=add(add(lateral,(0,0,y)),impact)')
src=src.replace('result.append(ang-bend)','result.append(ang-bend)').replace('return (length(horiz(offset)),-offset[2],result)','return (a,result)')
exec(src)
assert 'var offset=lateral+Vector3.up*height+impactOffset;' in s
v=re.search(r'var hitOffset=away\*\(recoil\*\(heavyHit\?([.\d]+)f:([.\d]+)f\)\)-Vector3.up\*\(([.\d]+)f\*recoil\);',s)
strong,light,dip=map(float,v.groups())
for heavy in False,True:
 all_rows=[]
 for starting in (0,.8,1.8,2.7,3.8):
  for i in range(101):
   q=i/100;t=starting+q*.76
   r=hero['Quiet'][round(t%3.52/3.52*100)]
   push=(strong if heavy else light)*recoil(q)
   sim=balance(r,1,t,(-push,0,-dip*recoil(q)))
   assert sim is not None,(q,t,heavy)
   gain=sim[0]
   all_rows.append((push*gain,max(map(abs,sim[1]))))
 assert max(x[0] for x in all_rows)>=(.027 if heavy else .020)
 assert max(x[1] for x in all_rows)<25
 print('heavy',heavy,'max usable recoil cm',round(max(x[0] for x in all_rows)*100,1),'max knee delta deg',round(max(x[1] for x in all_rows),1))
print('PASS: 1010 sampled poses, both boots anchored; same blue hit code and HP timing; red effect starts at confirmed hit.')
