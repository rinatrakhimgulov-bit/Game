from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-power-v26'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void LateUpdate'),('        void DrawHitNumber','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'ЭФФЕКТ УДАРА V2.7' in s
assert 'DrawCrescent(p,evt.Direction,evt.Combo!=null,redCore,redGlow,redEcho,redWaveOrigin,redWaveForward,redWaveCameraSide);' in s
assert 'DrawCrescent(p,evt.Direction,evt.Combo!=null,blueCore,blueGlow,blueEcho,blueOrigin,blueForward,blueCameraSide);' in s
for a,b in (('Core','Core'),('Glow','Glow'),('Echo','Echo')):
 def profile(name):return re.search(name+r'=MakePowerLine\("[^"]+",(\d+),new Color\([^)]+\),new Color\([^)]+\),([.\d]+)f,(\d+)\);',s).groups()
 assert profile('blue'+a)==profile('red'+b)
red=seg(s,'        void UpdateEnemyHitArt','        LineRenderer MakePowerLine')
assert red.index('if(p<hit)return;')<red.index('captured=true;damage=evt.Amount;')<red.index('DrawCrescent(')
assert 'if(foeAttacks&&evt.Hit)UpdateEnemyHitArt(evt,p);' in s
assert 'heroTakesHit=foeAttacks&&evt.Hit&&p>=TurnDuel.Contact' in s
blue=seg(s,'        void UpdateHitArt','        void DrawCrescent')
assert 'if(!evt.Hit){HideCrescents();return;}' in blue
v=re.search(r'var hitOffset=away\*\(recoil\*\(heavyHit\?([.\d]+)f:([.\d]+)f\)\)-Vector3.up\*\(([.\d]+)f\*recoil\);',s)
strong,light,dip=map(float,v.groups())
assert .039<strong<=.046 and .030<light<=.035
formula=re.search(r'return \(([.\d]+)f\+([.\d]+)f\*StepRamp\(StepPhase\(p,hit,([.\d]+)f\)\)\)\*\(1f-StepRamp\(StepPhase\(p,([.\d]+)f,([.\d]+)f\)\)\);',s)
initial,rise,end,start_out,end_out=map(float,formula.groups())
assert .72<initial<=.82 and abs(initial+rise-1)<1e-8 and end_out==.80
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
def recoil(q):
 if q<.37:return 0
 return (initial+rise*smooth(u(q,.37,end)))*(1-smooth(u(q,start_out,end_out)))
src=(p.parent/'field-idle-v24'/'verify_balance.py').read_text()
src=src[src.index('def guard('):src.index('steady=[]')]
src=src.replace('def balance(r,amount,t):','def balance(r,amount,t,impact):').replace('off=add(lateral,(0,0,y))','off=add(add(lateral,(0,0,y)),impact)')
src=src.replace('return (length(horiz(offset)),-offset[2],result)','return (a,result)')
exec(src)
assert 'var offset=lateral+Vector3.up*height+impactOffset;' in s
for magnitude in light,strong:
 rows=[]
 for t0 in (0,.8,1.8,2.7,3.8):
  for i in range(101):
   q=i/100;t=t0+q*.76
   r0=hero['Quiet'][round(t%3.52/3.52*100)]
   push=magnitude*recoil(q)
   sim=balance(r0,1,t,(-push,0,-dip*recoil(q)))
   assert sim is not None,(q,t,magnitude)
   a,k=sim
   rows.append((a*push,max(map(abs,k))))
 assert max(k for _,k in rows)<24
 print('peak tested push cm',round(max(a for a,_ in rows)*100,2),'knee delta deg',round(max(k for _,k in rows),1))
print('PASS: shared red/blue wave profiles; 1010 sampled poses; source HP and controls preserved.')
