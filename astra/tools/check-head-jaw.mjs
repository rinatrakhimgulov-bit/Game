import assert from 'node:assert/strict';
import {headPreset} from '../studio/head-expression.js';
import {createJawHead,poseJaw,mouthOpening} from '../studio/head-jaw.js';
import {auditSurface} from '../studio/volume-fusion.js';
import {writeFileSync} from 'node:fs';
const result={};
for(const kind of ['human','creature']){
 const recipe=headPreset(kind,84), model=createJawHead(recipe), base=model.segments[0], poses=[];
 const neutral=mouthOpening(model,base);
 assert(neutral>.003,'neutral mouth must have an aperture, not painted line');
 for(const a of [0,5,10,15,20,24]){
  const m=poseJaw(model,a), audit=auditSurface(m);
  assert.deepEqual(m.indices,base.indices,'jaw changes geometry, not topology');
  assert(audit.components===1&&!audit.boundary&&!audit.nonManifold&&!audit.orientationErrors&&!audit.degenerate&&audit.volume>0,JSON.stringify({kind,a,audit}));
  for(let i=0;i<base.positions.length;i+=3){
   if(base.positions[i+1]>.10||base.positions[i+1]<=0)
    assert.deepEqual(m.positions.slice(i,i+3),base.positions.slice(i,i+3),'upper face and neck must stay anchored');
  }
  poses.push({a,opening:mouthOpening(model,m)});
 }
 assert(poses.every((x,i)=>!i||x.opening>=poses[i-1].opening-.0004),JSON.stringify(poses));
 assert(poses.at(-1).opening>neutral+.007,JSON.stringify(poses));
 assert.throws(()=>poseJaw(model,99));
 result[kind]={poses,neutral,open:poses.at(-1).opening,model,closed:base,opened:poseJaw(model,24)};
 console.log('NEO_JAW',kind,JSON.stringify(poses));
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result));
