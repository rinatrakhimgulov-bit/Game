"""Install center-strike pose onto the exact R12 V7 torso-patch runtime."""
from pathlib import Path
import hashlib,sys
if len(sys.argv)!=2: raise SystemExit('Usage: python add_lunge.py CLIENT_COPY')
a=Path(sys.argv[1])/'astra.js'; raw=a.read_bytes()
want='715e2e441dc452acd3c164540ebb88dd29e5fef902f68b99ae0139ab7789c5cd'
digest=hashlib.sha256(raw).hexdigest()
current='519f136018f358275a1088c868357bbcbae7dde4d68d95fd14421d28708196d7'
if digest==current:
 print('V7 center lunge already installed');raise SystemExit(0)
if digest!=want: raise SystemExit('Install the exact V7 torso patch first; client unchanged.')
s=raw.decode('utf-8')
def once(old,new):
 global s
 if s.count(old)!=1: raise SystemExit('Unexpected source; client unchanged.')
 s=s.replace(old,new,1)
a0=s.index('// Survivor-only pose solver.')
b=s.index('async function r8Load(loader,spec){',a0)
s=s[:a0]+Path(__file__).with_name('survivor-lunge.js').read_text(encoding='utf-8')+'\n'+s[b:]
once("  const level=event?.direction==='up'?1:event?.direction==='down'?-1:0;\n  model.position.set","  const level=event?.direction==='up'?1:event?.direction==='down'?-1:0;\n  const slash=arena&&!enemy&&active&&event.hit&&event.direction==='center'&&!/rifle|gun/i.test(event.visualWeapon||'')?smooth(p)*smooth(Math.max(0,1-fall)):0;\n  model.position.set")
once('1.04+.28*p):.24','1.04+.28*p+.28*slash):.24')
once(')*guard+.09*fall;',')*guard+.09*fall-.158*slash;')
once('level,breath,lean,evade});','level,breath,lean,evade,slash});')
out=s.encode('utf-8')
if hashlib.sha256(out).hexdigest()!=current: raise SystemExit('Unexpected patch output; client unchanged.')
a.write_bytes(out)
