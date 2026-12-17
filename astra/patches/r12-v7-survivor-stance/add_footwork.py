from pathlib import Path
import hashlib,sys
if len(sys.argv)!=2: raise SystemExit('Usage: python add_footwork.py CLIENT_COPY')
a=Path(sys.argv[1])/'astra.js'; raw=a.read_bytes()
want='0081b51f1ceb257c4c86fc24a95efc3e1461804da2c81e4f654243167269b072'
digest=hashlib.sha256(raw).hexdigest()
current='c082a09406b999c165b7f3a525e07d660b8277a88d8d86d44a2f3e90c6591ebe'
if digest==current:
 print('V7 support foot and wind-up already installed');raise SystemExit(0)
if digest!=want: raise SystemExit('Install the exact V7 reference guard first; client unchanged.')
s=raw.decode('utf-8')
def once(old,new):
 global s
 if s.count(old)!=1: raise SystemExit('Unexpected source; client unchanged.')
 s=s.replace(old,new,1)
a0=s.index('// Survivor-only pose solver.')
b=s.index('async function r8Load(loader,spec){',a0)
s=s[:a0]+Path(__file__).with_name('survivor-footwork.js').read_text(encoding='utf-8')+'\n'+s[b:]
once('    survivorStance.update({p,draw,stride,step,fall,level,breath,lean,evade,slash,guardPose,clock});',
 '''    const windup=active&&t<c&&grip?.children.length&&!/rifle|gun/i.test(event.visualWeapon||'')?smooth(draw)*smooth(1-p)*.78:0;
    survivorStance.update({p,draw,stride,step,fall,level,breath,lean,evade,slash,guardPose,clock,windup});''')
out=s.encode('utf-8')
if hashlib.sha256(out).hexdigest()!=current: raise SystemExit('Unexpected patch output; client unchanged.')
a.write_bytes(out)
