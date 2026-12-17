"""Install planted Survivor attacks onto the exact V7 footwork runtime."""
import hashlib,sys
from pathlib import Path
if len(sys.argv)!=2: raise SystemExit('Usage: python add_planted.py CLIENT_COPY')
a=Path(sys.argv[1])/'astra.js';raw=a.read_bytes()
want='c082a09406b999c165b7f3a525e07d660b8277a88d8d86d44a2f3e90c6591ebe'
digest=hashlib.sha256(raw).hexdigest()
current='83f4251a480b1204af3e9494a8eb606d3607a73bf6022bea5598c1e1cb84eaba'
if digest==current:
 print('V7 planted Survivor already installed');raise SystemExit(0)
if digest!=want: raise SystemExit('Install the exact V7 support foot & wind-up patch first; client unchanged.')
s=raw.decode('utf-8')
def once(old,new):
 global s
 if s.count(old)!=1: raise SystemExit('Unexpected source; client unchanged.')
 s=s.replace(old,new,1)
a0=s.index('// Survivor-only pose solver.')
b=s.index('async function r8Load(loader,spec){',a0)
s=s[:a0]+Path(__file__).with_name('survivor-planted.js').read_text(encoding='utf-8')+'\n'+s[b:]
once('arena?g71WorldX(side,event,t,c):0,0,0);','arena?g71WorldX(side,!enemy&&active?null:event,t,c):0,0,0);')
once('enemy?Math.PI+.52:1.04+.28*p+.28*slash-.16*guardPose','enemy?Math.PI+.52:.88')
once('(-.084+.031*p+.039*fall)*guard+.09*fall-.158*slash-.174*guardPose','(-.088+.039*fall)*guard+.09*fall')
once('const actor={root,anchor:()=>model.position.clone(),pose,animations,','const actor={root,anchor:()=>model.position.clone(),plantedStrike:!enemy,pose,animations,')
once('g71MotionX("hero",x,R,w)-400','g71MotionX("hero",u.plantedStrike&&x?.actor==="hero"?null:x,R,w)-400')
once(" const p=project(new L(av.x,height,0)),q=project(new L(bv.x,height,0));",
      " const planted=event.kind==='attack'&&event.actor==='hero'&&a?.plantedStrike;\n const hand=planted?a.focus('hand_r'):null;\n const p=project(new L(hand?.x??av.x,height,hand?.z??0)),q=project(new L(bv.x,height,0));")
once("actor:{x:p.x/s,facing},target:{x:q.x/s}", "actor:{x:p.x/s-(planted?38:0),facing},target:{x:q.x/s}")
out=s.encode('utf-8')
if hashlib.sha256(out).hexdigest()!=current: raise SystemExit('Unexpected patch output; client unchanged.')
a.write_bytes(out)
