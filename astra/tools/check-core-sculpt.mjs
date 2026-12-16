import assert from 'node:assert/strict';
import {generate,recipe} from '../studio/core/body.js';
import {normalizeSculpt,deformPoint,applySculpt} from '../studio/core/sculpt.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const r=recipe(JSON.parse(readFileSync(new URL('../../factory/examples/core/scavenger.json',import.meta.url))));
const model=generate(r);
const body=model.segments.find(s=>s.name==='body_core');
const c=model.anchors.chest,points=body.positions;
let best=null;
for(let i=0;i<points.length;i+=3){
 const q=points.slice(i,i+3);
 if(q[0]<.07||q[0]>.19||Math.abs(q[1]-c[1])>.065||q[2]<c[2]+.06)continue;
 if(model.bones.some(b=>Math.hypot(...b.point.map((v,j)=>v-q[j]))<.055))continue;
 const score=Math.abs(q[0]-.12)+Math.abs(q[1]-c[1]);
 if(!best||score<best.score)best={q,score};
}
assert(best,'No chest surface test point');
const stroke={mode:'draw',center:best.q,direction:[0,0,1],radius:.05,strength:.16,mirror:true};
const carved={...stroke,mode:'draw',strength:-.08,center:[best.q[0],best.q[1]-.045,best.q[2]]};
const sculpt=applySculpt(model,[stroke,carved],model.bones);
assert(sculpt.sculptReport.movedVertices>0&&sculpt.sculptReport.maxShiftMm>1);
assert.deepEqual(sculpt.segments.map(s=>s.indices),model.segments.map(s=>s.indices));
assert.deepEqual(sculpt.anchors,model.anchors);
assert.deepEqual(sculpt.audits.map(a=>[a.boundary,a.nonManifold,a.components]),model.audits.map(a=>[a.boundary,a.nonManifold,a.components]));
const replay=generate({...r,sculpt:[stroke,carved]});
assert.deepEqual(replay.segments.map(s=>s.positions),sculpt.segments.map(s=>s.positions));
assert.throws(()=>normalizeSculpt([{...stroke,strength:1}]));
assert.throws(()=>applySculpt(model,[{...stroke,center:model.bones[0].point}],model.bones));
for(const mode of ['flatten','pinch','grab']){
 const p=[0,0,0];assert(deformPoint(.01,.01,.01,{...stroke,mode,center:[0,0,0],mirror:false},p));assert(p.every(Number.isFinite));
}
console.log('NEO_SCULPT_PASS',JSON.stringify(replay.sculptReport));
if(process.argv[2]){
 const dir=process.argv[2];mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/recipe.json',JSON.stringify(replay.recipe,null,2));
 writeFileSync(dir+'/report.json',JSON.stringify(replay.sculptReport,null,2));
}
