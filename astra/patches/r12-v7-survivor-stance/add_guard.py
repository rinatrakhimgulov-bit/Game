"""Install the reference guard pose on a copy of the exact R12 V7 lunge build."""
from pathlib import Path
import hashlib,sys
if len(sys.argv)!=2: raise SystemExit('Usage: python add_guard.py CLIENT_COPY')
a=Path(sys.argv[1])/'astra.js'; raw=a.read_bytes()
want='519f136018f358275a1088c868357bbcbae7dde4d68d95fd14421d28708196d7'
digest=hashlib.sha256(raw).hexdigest()
current='0081b51f1ceb257c4c86fc24a95efc3e1461804da2c81e4f654243167269b072'
if digest==current:
 print('V7 reference guard already installed');raise SystemExit(0)
if digest!=want: raise SystemExit('Install the exact V7 center lunge patch first; client unchanged.')
s=raw.decode('utf-8')
def once(old,new):
 global s
 if s.count(old)!=1: raise SystemExit('Unexpected source; client unchanged.')
 s=s.replace(old,new,1)
a0=s.index('// Survivor-only pose solver.')
b=s.index('async function r8Load(loader,spec){',a0)
s=s[:a0]+Path(__file__).with_name('survivor-guard.js').read_text(encoding='utf-8')+'\n'+s[b:]
once('  model.position.set(Number.isFinite(hybridX)?', '  const guardPose=arena&&!enemy?(1-p)*(1-.58*draw)*(1-fall)*(1-.8*lean)*(1-.6*evade):0;\n  model.position.set(Number.isFinite(hybridX)?')
once('+.28*slash):.24','+.28*slash-.16*guardPose):.24')
once('-.158*slash;','-.158*slash-.174*guardPose;')
once('level,breath,lean,evade,slash});','level,breath,lean,evade,slash,guardPose,clock});')
once("      bones[f+'_0'+n+'_'+side].rotateX(curls[n-1]*(side==='r'?1+p*.49:1.04));", """      bones[f+'_0'+n+'_'+side].rotateX(curls[n-1]*(side==='r'?1+p*.49:1.04-guardPose*(f==='index'?.68:f==='middle'?.60:f==='ring'?.46:.34)));""")
out=s.encode('utf-8')
if hashlib.sha256(out).hexdigest()!=current: raise SystemExit('Unexpected patch output; client unchanged.')
a.write_bytes(out)
