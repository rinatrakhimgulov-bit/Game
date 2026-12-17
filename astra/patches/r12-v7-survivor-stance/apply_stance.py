"""Install the Survivor-only stance in an explicit client copy. No battle timing/VFX edits."""
from pathlib import Path
import hashlib, sys
if len(sys.argv)!=2:
    raise SystemExit('Usage: python apply_stance.py PATH_TO_CLIENT_COPY')
a=Path(sys.argv[1])/'astra.js'
original=a.read_bytes()
s=original.decode('utf-8')
marker='// Survivor-only pose solver.'
digest=hashlib.sha256(original).hexdigest()
base='86b9f0b2678004369141875a49b598ceeebf864439a74d18ba1fd3260e1462a7'
first='512a490d64f1a5109e4e4e6336d9e498a389afb8c02417600b23aa6de25e6b6f'
current='715e2e441dc452acd3c164540ebb88dd29e5fef902f68b99ae0139ab7789c5cd'
if digest==current:
    print('V7 stance with torso adjustment already installed');raise SystemExit(0)
if digest not in (base,first):
    raise SystemExit('Unrecognized R12 client: verify the exact V7 integration build; unchanged.')
m=(Path(__file__).parent/'survivor-stance.js').read_text(encoding='utf-8')
def once(old,new):
 global s
 assert s.count(old)==1,(old[:90],s.count(old))
 s=s.replace(old,new,1)
if digest==base:
 once('async function r8Load(loader,spec){',m+'\nasync function r8Load(loader,spec){')
 start=s.index(' function pose(clock,arena,event,t=0,c=.5,outcome,hybridX){',s.index('async function r8Load'))
 s=s[:start]+' const survivorStance=enemy?null:createV7SurvivorStance(model,bones,aim,grip);\n'+s[start:]
 once('   model.position.y=-.045*guard-.008*p+.09*fall;', '   model.position.y=(-.084+.031*p+.039*fall)*guard+.09*fall;')
 once('   bones.spine_01.rotateX(.065*guard+.115*p-.07*draw-.26*lean+breath);','   bones.spine_01.rotateX(.065*guard+.115*p-.07*draw-.26*lean+breath+.030*guard*(1-p)*(1-fall));')
 once('   bones.spine_03.rotateY(.21*p-.08*guard-.16*draw);','   bones.spine_03.rotateY(.21*p-.08*guard-.16*draw+.031*guard*(1-p)*(1-fall));')
 once('   bones.head.rotateY(.42*guard-.24*p);','   bones.head.rotateY(.42*guard-.24*p+.072*guard*(1-p)*(1-fall));')
 a0=s.index("    aim('thigh_l',.20,-.94,.39+.47*stride);",s.index(' const survivorStance='))
 b=s.index('    const curls=[.23,.29,.12];',a0)
 s=s[:a0]+'    survivorStance({p,draw,stride,step,fall,level,breath});\n'+s[b:]
else:
 start=s.index(marker)
 end=s.index('async function r8Load(loader,spec){',start)
 s=s[:start]+m+'\n'+s[end:]
once('    survivorStance({p,draw,stride,step,fall,level,breath});','    survivorStance.update({p,draw,stride,step,fall,level,breath,lean,evade});')
once('   for(const [k,q] of Object.entries(rest))bones[k].quaternion.copy(q);','   survivorStance.resetRoot();\n   for(const [k,q] of Object.entries(rest))bones[k].quaternion.copy(q);')
out=s.encode('utf-8')
if hashlib.sha256(out).hexdigest()!=current:
    raise SystemExit('Unexpected patch output; client unchanged.')
a.write_bytes(out)
