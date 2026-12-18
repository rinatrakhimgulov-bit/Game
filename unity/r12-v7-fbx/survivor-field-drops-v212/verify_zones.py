from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-drops-v211'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
assert s.split('        void ClearHitArt')[1].replace('V2.12','V2.11')==old.split('        void ClearHitArt')[1]
assert seg(s,'        bool PlayerTurn','        void UpdateImpactDrops')==seg(old,'        bool PlayerTurn','        void UpdateImpactDrops')
fill=seg(s,'        void FillImpactDrop','        void ClearHitArt')
baseline=seg(old,'        void FillImpactDrop','        void ClearHitArt')
assert fill.split('            Color32 pigment=')[0]==baseline.split('            Color32 pigment=')[0]
assert 'dropVertices[ringStart+k]=local.InverseTransformPoint(world+vector*.77f);' in fill
colors=[tuple(map(int,c)) for c in re.findall(r'new Color32\((\d+),(\d+),(\d+),255\)',fill)]
assert len(colors)==4 and all(180<=r<=235 and g<40 and b<52 and r>4*b for r,g,b in colors)
fx=seg(s,'        void UpdateImpactDrops','        void FillImpactDrop')
assert 'attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact' in fx
assert 'dropOrigin=ImpactSurface(evt,dropsOnHero,heavy,away,towardCamera);' in fx
assert 'evt.Direction==Direction.Up?.20f:evt.Direction==Direction.Down?-.14f:0f' in fx
assert 'marker.position-center,side' in fx
def grab(pat):return float(re.search(pat,fx)[1])
hi=grab(r'center=Vector3.Lerp\(chest,neck,([.\d]+)f\)')
mid=grab(r'center=Vector3.Lerp\(chest,pelvis,([.\d]+)f\)')
lo=grab(r'Vector3.Lerp\(hip.position,knee.position,([.\d]+)f\)')
facing=grab(r'Vector3.Dot\(towardCamera,side\)\*([.\d]+)f')
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
def lerp(a,b,t):return add(a,mul(sub(b,a),t))
for player in (True,False):
 source=hero['Quiet'] if player else foe['HitReact']
 k=('spine_03','neck_01','pelvis') if player else ('Chest','Neck','Pelvis')
 scale=1 if player else factor
 contrasts=[]
 for idx,row in enumerate(source):
  # Exclude the last non-contact portion after the particles have already been seeded.
  if idx>45 and not player:break
  chest,neck,pelvis=(mul(F(row,n),scale) for n in k)
  high=lerp(chest,neck,hi);middle=lerp(chest,pelvis,mid)
  away=(-1,0,0) if player else tuple(-x for x in axis)
  side=cross((0,0,1),away)
  def leg(side):
   names=[f'{n}_{side.lower()}' if player else f'{n}.{side.upper()}' for n in (('thigh','calf') if player else ('Thigh','Shin'))]
   h,j=(mul(F(row,n),scale) for n in names)
   return lerp(h,j,lo)
  low=max((leg(x) for x in 'lr'),key=lambda a:dot(a,add(mul(away,-1),(0,-.34,0))))
  diff=(high[2]-middle[2],middle[2]-low[2])
  assert diff[0]>.12 and diff[1]>.24,(player,idx,diff)
  # Vary the attacker marker across the rig: it can move the emitter sideways, never into another height band.
  for center,radius,width in ((high,.105,.112),(middle,.135,.14),(low,.090,.079)):
   for marker in (add(center,(0,.6,.35)), add(center,(0,-.6,-.21))):
    bias=max(-width,min(width,.5*dot(sub(marker,center),side)))
    emitter=add(sub(center,mul(away,radius)),mul(side,bias-facing))
    assert abs(emitter[2]-center[2])<1e-8
    assert dot(sub(emitter,center),away)<-.08
  contrasts.append(diff)
 print(('Survivor' if player else 'Scavenger'),'min band gaps cm',[round(min(x[i] for x in contrasts)*100,1) for i in (0,1)])
print('PASS: top/chest/thigh have distinct height bands, emitter faces the attacking limb, combat, waves and drop shapes unchanged.')
