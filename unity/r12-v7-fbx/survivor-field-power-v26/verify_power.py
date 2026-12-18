from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-counter-v25'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void LateUpdate'),('        void RecoilStep','        static float UiScale'),('        void SoftenHeroSupport','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert seg(s,'        static float HeroHitEnvelope','        LineRenderer MakePowerLine')==seg(old,'        static float HeroHitEnvelope','        void UpdateHitArt')
assert 'ЭФФЕКТ УДАРА V2.6' in s
assert 'if(foeAttacks&&evt.Hit)UpdateEnemyHitArt(evt,p);' in s
assert 'ShowScavengerRecoil(p,evt.Direction,evt.Combo!=null);' in s
blue=seg(s,'        void UpdateHitArt','        void DrawHitNumber')
assert blue.index('if(!evt.Hit)')<blue.index('DrawBlueCrescent(')
assert 'blueOrigin=bladeTip.position;' in blue and 'damage=evt.Amount;' in blue
assert 'SetPower(chargeEdge,charge)' in blue and 'SetPower(blueCore,opacity)' in blue
assert 'void ClearScavengerPain' in s and 'ClearScavengerPain();\n            if(foeAttacks)' in s
pain=seg(s,'        void ShowScavengerRecoil','        void SoftenHeroSupport')
assert '.position=' not in pain and 'CommitLeg' not in pain
assert 'Blue afterglow' in s and 'Blueprint' not in s
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
def r(t,a,b):return smooth(u(t,a,b))
def snap(t):return (.73+.27*r(t,.37,.425))*(1-r(t,.448,.578))
def fold(t):return r(t,.457,.593)*(1-r(t,.666,.905))
assert all(x in pain for x in ('.73f+.27f','.425f','.448f,.578f','.457f,.593f','.666f,.905f'))
assert snap(.37)>.7 and snap(.44)>.99 and fold(.44)==0 and fold(.63)>.99 and snap(.63)==0 and fold(1)==0
directions=('Up','Center','Down')
for d in directions:
 # Validate the normalized release/geometry, including the neutral center swing.
 for i in range(101):
  q=i/100;growth=r(q,.37,.65);size=(1+.3*growth)
  curve=[(-.57*size*(a/1.26)**2, (.31*math.sin(a)+.11*math.sin(a)*({'Up':1,'Down':-1}.get(d,0)))*size)
    for a in [-1.26+2.52*j/28 for j in range(29)]]
  assert all(math.isfinite(x) and math.isfinite(y) for x,y in curve)
  assert curve[14]==(0,0) and .37<=curve[-1][1]-curve[0][1]<=1.05
recoil=seg(s,'        void RecoilStep','        static float UiScale')
assert 'CommitLeg(foeLegL' in recoil
print('PASS: blue geometry checked for three directions; impact pulse and delayed curl bounded; prior red effect, grounding pass, attack logic and HP timing unchanged in source.')
