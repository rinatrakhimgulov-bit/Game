from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-drops-v29'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
assert s.split('        void UpdateImpactDrops')[0].replace('DropCapacity=48','DropCapacity=19')==old.split('        void UpdateImpactDrops')[0]
assert s.split('        void ClearHitArt')[1].replace('V2.10','V2.9')==old.split('        void ClearHitArt')[1]
fx=seg(s,'        void UpdateImpactDrops','        void ClearHitArt')
assert 'attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact' in fx
assert 'if(!show){ResetImpactDrops();return;}' in fx
cap=int(re.search(r'const int DropCapacity=(\d+);',s)[1])
plain=int(re.search(r'dropCount=evt.Combo!=null\?DropCapacity:(\d+);',fx)[1])
assert cap==48 and plain==34
delay=float(re.search(r'dropDelay\[i\]=boldDrop\?0f:([.\d]+)f',fx)[1])
small,extra=map(float,re.search(r'dropLife\[i\]=([.\d]+)f\+([.\d]+)f\*DropUnit',fx).groups())
g=float(re.search(r'Vector3.up\*\(([.\d]+)f\*age\*age\)',fx)[1])
assert small+extra+delay<.34
def h(x):
 u=x&0xffffffff
 u^=u>>16
 u=(u*0x7feb352d)&0xffffffff
 u^=u>>15
 u=(u*0x846ca68b)&0xffffffff
 u^=u>>16
 return (u&0xffff)/65535
def val(i,key):
 bold=i%5==0
 start=0 if bold else delay*h(key+2)
 life=small+extra*h(key+3)
 scale=h(key+4)
 radius=.016+.011*scale if bold else .0055+.0085*scale
 forward=.56+1.41*h(key+5)
 v=.15+1.21*h(key+6)
 return start,life,radius,forward,v
maxreach=0
for defender in (0,1):
 for d in range(3):
  for count in (plain,cap):
   seed=59*191+d*589+351*defender
   items=[val(i,seed+17*i) for i in range(count)]
   assert sum(t==0 and rad>=.016 for t,_,rad,_,_ in items)>=6
   assert sum(t<=.041<t+span for t,span,*_ in items)==count
   for start,life,r,vx,vy in items:
    assert .004<r<.028
    maxreach=max(maxreach,life*vx)
    assert min(.58+vy*t-g*t*t-r for t in (0,life))>.31
assert maxreach<.57
assert 'i%6==0?207:153' in fx and 'i%6==0?185:135' in fx
assert 'seconds>.34f' in fx and 'Random.' not in fx
print('PASS: 34/48 particles, dense initial streaks, no persistent drops, max horizontal component m',round(maxreach,3),'; wave and combat code unchanged.')
