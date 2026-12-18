from pathlib import Path
import math,json,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-hit'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void LateUpdate'),('        void ClearHitArt','        void RecoilStep'),('        void TryTurnHeroChest','        void ApplyFoeStep'),('        static float KneeAngle','        void ApplyFoeIdle')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'clipping=TextClipping.Clip' in s
base_line='heroToeR.rotation=pivot*toeRotation;'
new_line='heroToeR.rotation=Quaternion.AngleAxis(Mathf.Clamp(facingDelta,-26f,26f)*lift,plant)*toeRotation;'
v2=(p.parent/'field-hit-v2'/'FieldHitDuel.cs').read_text()
assert v2.count(base_line)==1 and s==v2.replace(base_line,new_line).replace('ЭФФЕКТ УДАРА V2','ЭФФЕКТ УДАРА V2.1')
assert 'if(toeWasPivoted&&heroToeR){heroToeR.localRotation=toeSampleLocal;toeWasPivoted=false;}' in s
assert 'ЭФФЕКТ УДАРА V2' in s
assert '        }\n        void RecoilStep' in s
assert 'if(!heroAttacks||!evt.Hit){ClearHitArt();return;}' in s
assert 'damage=evt.Amount;' in s
def scalar(pattern):
 return float(re.search(pattern,s)[1])
yaw=scalar(r'Clamp\(facingDelta,-[.\d]+f,([.\d]+)f\)')
roll=scalar(r'var roll=pivot\*Quaternion.AngleAxis\(([.\d]+)f')
flex=scalar(r'float flex=Mathf.Min\(([.\d]+)f')
floor=scalar(r'beforeR-([.\d]+)f')
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
part=pre[pre.index('def aa('):pre.index('n=0;ok=0;at=[]')]
exec(part.replace('min(4,max(0,bef-156))','min(flex_cap,max(0,bef-flex_floor))')
 .replace('u(t,.275,.38)','u(t,.255,.37)').replace('cli(face,-16,16)','cli(face,-yaw,yaw)').replace('aa(ax,16*lift)','aa(ax,roll*lift)'))
flex_cap,flex_floor=flex,floor
old_sim={}
exec(part,globals(),old_sim)
# Compare all attack contact frames; model the same constraints as the runtime.
n=ok=0
for name,rows in hero.items():
 if name=='Quiet':continue
 for i in range(25,61):
  n+=1;ok+=simulate(i/100,rows[i]) is not None
 before=old_sim['simulate'](.37,rows[37]);after=simulate(.37,rows[37])
 assert before and after and 7<=after[0]-before[0]<=19 and 3<=after[1]-before[1]<=8, (name,before,after)
 assert 1.0<before[5]-after[5]<4.5 and after[3]>2,(name,before,after)
 toe=rows[37]['ball_r'][0]; foot=rows[37]['foot_r'][0]
 face=signed(horiz(sub(toe,foot)),(1,0,0))
 assert abs(cli(face,-26,26)-cli(face,-22,22))==4
 print(name,'forefoot yaw at contact: 22 -> 26 deg')
 print(name,'ankle lift mm',before[0],after[0],'toe yaw°',before[1],after[1],'right knee°',round(before[5],1),round(after[5],1))
assert ok==n,(ok,n)
recoil=(p.parent/'field-hit'/'verify.py').read_text()
frag=recoil[recoil.index('away=mul(axis,-1)'):recoil.index('for combo in (False,True)')]
v1={};exec(frag,globals(),v1)
v1['recovery']=__import__('types').FunctionType(v1['recovery'].__code__,dict(globals(),**v1))
def pair(expr):
 m=re.search(expr,s);return tuple(float(x) for x in m.groups())
sc,sn=pair(r'float stride=\(combo\?([.\d]+)f:([.\d]+)f\)')
bc,bn=pair(r'move=away\*\(\(combo\?([.\d]+)f:([.\d]+)f\)')
frag=frag.replace('(.26 if combo else .21)','(sc if combo else sn)').replace('(.175 if combo else .135)','(bc if combo else bn)')
frag=frag.replace(' for a in [1,.8,.6,.4,.2]:',' def fit(a):').replace('for combo in (False,True):','')
frag += """
 if fit(1):return fit(1)
 low=next((x for x in (.8,.6,.4,.2,0) if fit(x)),None)
 if low is None:return
 high=low+.2
 for i in range(9):
  m=(low+high)*.5
  if fit(m):low=m
  else:high=m
 return fit(low)
"""
exec(frag)
for combo in (False,True):
 before=[v1['recovery'](i/100,combo) for i in range(101)]
 after=[recovery(i/100,combo) for i in range(101)]
 assert all(before) and all(after)
 b=[max(x[k] for x in before) for k in (1,2)]
 a=[max(x[k] for x in after) for k in (1,2)]
 assert .04<=a[0]-b[0]<=.13 and .06<=a[1]-b[1]<=.19,(b,a)
 assert after[0][1:3]==after[-1][1:3]==(0,0)
 assert max(abs(x[1]-y[1]) for x,y in zip(after,after[1:]))<.020
 print('combo',combo,'extra body displacement and step cm',[round(x*100,1) for x in b],[round(x*100,1) for x in a], 'max ankle correction°',round(max(max(x[3:]) for x in after),1))
print('PASS: 216 Survivor + 202 Scavenger sampled frames; static Unity script checks, no Unity runtime.')
