from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-power-v28'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void LateUpdate'),('        void ClearHitArt','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'ЭФФЕКТ УДАРА V2.9' in s
assert 'UpdateImpactDrops(evt,attack,p);' in s
assert 'ResetImpactDrops();' in seg(s,'        void ResetFight','        double Roll')
fx=seg(s,'        void UpdateImpactDrops','        void ClearHitArt')
assert 'attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact' in fx
assert 'if(!show){ResetImpactDrops();return;}' in fx
assert 'if(dropEvent!=evt||p<dropPhase)' in fx
assert 'evt.Actor==Side.Enemy' in fx
assert 'dropMesh.RecalculateBounds();' in fx
assert 'Random.' not in fx
assert '(p-(float)TurnDuel.Contact)*TurnDuel.DurationMs*.001f' in fx
n=int(re.search(r'const int DropCapacity=(\d+);',s)[1]);assert n<=20
small,extra=map(float,re.search(r'dropLife\[i\]=([.\d]+)f\+([.\d]+)f\*DropUnit',s).groups())
a,b=map(float,re.search(r'dropRadius\[i\]=([.\d]+)f\+([.\d]+)f\*DropUnit',s).groups())
delay=float(re.search(r'dropDelay\[i\]=i==0\?0f:([.\d]+)f',s)[1])
g=float(re.search(r'Vector3.up\*\(([.\d]+)f\*age\*age\)',fx)[1])
def h(x):
 u=x&0xffffffff
 u^=u>>16
 u=(u*0x7feb352d)&0xffffffff
 u^=u>>15
 u=(u*0x846ca68b)&0xffffffff
 u^=u>>16
 return (u&0xffff)/65535
assert '0x7feb352d' in s and '0x846ca68b' in s
maximum=0
for defender in (0,1):
 for d in range(3):
  for combo in (False,True):
   amount=59
   seed=amount*191+d*589+351*defender
   items=[]
   for i in range(n if combo else 13):
    base=seed+17*i
    start=0 if i==0 else delay*h(base+2)
    life=small+extra*h(base+3)
    radius=a+b*h(base+4)
    velocity=.48+1.23*h(base+5)
    lift=.23+.88*h(base+6)
    items.append((start,life,radius,velocity,lift))
    assert 0<radius<.017 and start+life<.25
    maximum=max(maximum,velocity*life)
    for k in range(30):
     age=life*k/30
     assert .58+lift*age-g*age*age-radius>.40
   assert sum(t<=.033<t+span for t,span,*_ in items)>=11
   assert not any(t<=.28<t+span for t,span,*_ in items)
print('PASS: 12 burst variants; no persistent drops, max horizontal component m',round(maximum,2),'; waves, controls and combat unchanged in source.')
