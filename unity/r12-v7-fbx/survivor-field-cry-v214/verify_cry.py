from pathlib import Path
import math,re,base64,statistics
from render_cry import render,decode,sample_rate
p=Path(__file__).resolve().parent
s=(p/'FieldHitDuel.cs').read_text()
old=(p.parent/'field-drops-v213'/'FieldHitDuel.cs').read_text()
def seg(x,a,b):return x[x.index(a):x.index(b,x.index(a)+len(a))]
assert 'ЭФФЕКТ УДАРА V2.14' in s
for a,b in [('        bool PlayerTurn','        void LateUpdate'),('        void UpdateEnemyHitArt','        LineRenderer MakePowerLine'),('        void SoftenHeroSupport','        void OnGUI')]:
 assert seg(s,a,b)==seg(old,a,b),a
assert 'return frontThigh-away*.045f+towardCamera*.36f;' in s
blue=seg(s,'        void UpdateHitArt','        void DrawCrescent')
assert blue.index('if(!evt.Hit)')<blue.index('if(p<hit)return;')<blue.index('if(!captured)')<blue.index('PlayFoeCry(evt.Combo!=null);')
assert 'crySource.Pause();' in s and 'crySource.UnPause();' in s and 'crySource.Stop();' in s
audio=s[s.index('const string CryPayload='):s.index('        void UpdateImpactDrops')]
raw=base64.b64decode(''.join(re.findall(r'"([A-Za-z0-9+/=]+)"',audio)))
assert raw==render()
data=decode(raw)
assert .38<len(data)/sample_rate<.48
assert .80<max(map(abs,data))<.90
assert sum(abs(v) for v in data[:100])<1.6 and sum(abs(v) for v in data[-100:])<.05
assert statistics.pstdev(data)>.11
print('PASS: embedded original cry length and peak verified, trigger only on hero hit, pause/reset covered in source.')
pre=(p.parent/'field-impact-v4'/'test_v4.py').read_text()
exec(pre[:pre.index('a=[foe_step')])
src=(p.parent/'field-hit-v2'/'verify.py').read_text()
initial=(p.parent/'field-hit'/'verify.py').read_text()
frag=initial[initial.index('away=mul(axis,-1)'):initial.index('for combo in (False,True)')]
run=src[src.index('frag=frag.replace(\' for a in'):src.index('for combo in (False,True):\n before=')]
def pair(pat):
 return tuple(map(float,re.search(pat,s).groups()))
sc,sn=pair(r'float stride=\(combo\?([.\d]+)f:([.\d]+)f\)')
bc,bn=pair(r'move=away\*\(\(combo\?([.\d]+)f:([.\d]+)f\)')
drop=float(re.search(r'Vector3 move=away\*\(\(combo\?[^)]*\)\*follow\)-Vector3.up\*\(([.\d]+)f\*follow\)',s)[1])
frag=frag.replace('(.26 if combo else .21)','(sc if combo else sn)').replace('(.175 if combo else .135)','(bc if combo else bn)').replace('-.018*follow','-drop*follow')
exec(run)
for c in (False,True):
 rows=[recovery(i/100,c) for i in range(101)]
 assert all(rows)
 body=max(x[1] for x in rows);stride=max(x[2] for x in rows)
 assert body>(.239 if c else .215) and stride>(.366 if c else .325)
 assert max(abs(x[1]-y[1]) for x,y in zip(rows,rows[1:]))<.028
 assert rows[-1][1:3]==(0,0)
 print('combo',c,'back step cm',round(stride*100,1),'body shift cm',round(body*100,1))
print('PASS: front foot anchored in numerical recoil check; back step returns to guard.')
