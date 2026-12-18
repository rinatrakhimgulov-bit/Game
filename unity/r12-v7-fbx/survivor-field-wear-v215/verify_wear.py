from pathlib import Path
import math,re
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-cry-v214'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
for a,b in [('        bool PlayerTurn','        void LateUpdate'),('        void ClearHitArt','        void OnGUI'),('        void UpdateImpactDrops','        void ClearHitArt')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'ЭФФЕКТ УДАРА V2.15' in s
wear=seg(s,'        struct WearPin','        void InitImpactDrops')
assert 'attack&&evt.Hit&&evt.Amount>0&&p>=TurnDuel.Contact&&!replay&&markedEvent!=evt' in s
assert 'ResetWear();' in seg(s,'        void ResetFight','        double Roll')
assert 'marks[slot].hits=Mathf.Min(4,marks[slot].hits+1);' in wear
assert 'return n=="CargoPants"' in wear and 'return n=="FieldJacket"' in wear
assert 'StartsWith("13")' in wear and 'StartsWith("01")' in wear
assert 'w.renderer.BakeMesh(w.baked,false);' in wear
assert 'w.positions[i.a]*i.bary.x+w.positions[i.b]*i.bary.y+w.positions[i.c]*i.bary.z' in wear
assert 'patch.hits>=2?wearTextures[1]:wearTextures[0]' in wear
assert not re.search(r'(\.SetPixel\(|\.mainTexture\s*=|\.sharedMaterials\s*=)',wear)
assert 'n.setRenderer.enabled=false;' not in wear
def bary(q,u,v,w):
 a=(v[0]-u[0],v[1]-u[1]);b=(w[0]-u[0],w[1]-u[1]);d=(q[0]-u[0],q[1]-u[1])
 det=a[0]*b[1]-a[1]*b[0]
 y=(d[0]*b[1]-d[1]*b[0])/det;z=(a[0]*d[1]-a[1]*d[0])/det
 return (1-y-z,y,z)
p0=(.18,.27);q=bary(p0,(0,0),(1,0),(0,1))
assert all(x>0 for x in q)
for a,b,c in (((0,0),(1,0),(0,1)),((.027,-.13),(.97,.25),(-.21,1.48))):
 d=tuple(sum(w*v[i] for w,v in zip(q,(a,b,c))) for i in (0,1))
 assert all(abs(x-y)<1e-8 for x,y in zip(q,bary(d,a,b,c)))
print('PASS: stains are reprojected from deformed garment triangles, accumulate per confirmed live-hit zone, reset per fight; replay and core combat unchanged.')
