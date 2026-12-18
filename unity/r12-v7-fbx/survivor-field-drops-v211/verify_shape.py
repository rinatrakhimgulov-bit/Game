from pathlib import Path
import math,re,colorsys
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-drops-v210'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
assert s.split('        void ClearHitArt')[1].replace('V2.11','V2.10')==old.split('        void ClearHitArt')[1]
assert seg(s,'        bool PlayerTurn','        void InitImpactDrops')==seg(old,'        bool PlayerTurn','        void InitImpactDrops')
assert 'attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact' in s
assert 'const int DropSides=12;' in s and 'DropStride=1+DropSides*2' in s
assert 'var indices=new int[DropCapacity*DropSides*9];' in s
assert 'indices[t]=v;indices[t+1]=a;indices[t+2]=b;' in s
assert 'indices[t+3]=a;indices[t+4]=c;indices[t+5]=b;' in s
assert 'indices[t+6]=b;indices[t+7]=c;indices[t+8]=d;' in s
assert 'i*DropStride+1' in s and 'dropColors[ringStart+DropSides+k]=edge;' in s
assert 'if(seconds>.34f)' in s
shape=seg(s,'        void InitImpactDrops','        void OnDestroy')
assert '(Mathf.Sin(theta)*(.85f+.26f*z)' in shape
assert 'z-.43f*Mathf.Pow(Mathf.Max(0f,-z),3f)' in shape
assert 'DropUnit(i*53+k*131+3)' in shape
cols=re.findall(r'new Color32\((\d+),(\d+),(\d+),\d+\)',s[s.index('        void FillImpactDrop'):s.index('        void ClearHitArt')])
rgb=[tuple(map(int,c)) for c in cols];assert len(rgb)==4
for color in rgb:
 h,sat,v=colorsys.rgb_to_hsv(*(i/255 for i in color))
 assert .90<h<1 and .71<sat<.97 and .26<v<.71,color
def h(x):
 u=x&0xffffffff
 u^=u>>16
 u=(u*0x7feb352d)&0xffffffff
 u^=u>>15
 u=(u*0x846ca68b)&0xffffffff
 u^=u>>16
 return (u&0xffff)/65535
def tri(u,v,w):return (v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0])
for i in range(48):
 outer=[]
 for k in range(12):
  theta=k*math.tau/12
  z=math.cos(theta)
  jitter=.92+.16*h(i*53+k*131+3)
  outer.append((math.sin(theta)*(.85+.26*z)*jitter,(z-.43*max(0,-z)**3)*jitter))
 assert max(y for _,y in outer)<1.1 and min(y for _,y in outer)<-1.3
 inner=[(x*.77,y*.77) for x,y in outer]
 for j in range(12):
  m=(j+1)%12
  tests=[tri((0,0),inner[j],inner[m]),tri(inner[j],outer[j],inner[m]),tri(inner[m],outer[j],outer[m])]
  assert all(t<-.01 for t in tests),(i,j,tests)
print('PASS: 48 nondegenerate rounded silhouettes with tapered tails and soft edges, burgundy palette checked, HP and waves unchanged.')
