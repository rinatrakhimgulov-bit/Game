import assert from 'node:assert/strict';
import {createRecipe} from '../studio/recipe.js';
import {generateAssembly,createAssemblyDetails,normalizeAssemblyDetails} from '../studio/assembly.js';
const r=createRecipe(),d=createAssemblyDetails();
const m=generateAssembly(r,{resolution:56},d);
assert.equal(m.segments.length,8);
assert.equal(m.attachments.length,5);
assert(m.attachments.every(a=>a.error<1e-10));
assert.equal(m.rigged,false);assert.equal(m.welded,false);
assert(Math.abs(m.bounds.max[1]-r.anatomy.height)<1e-8);
for(const s of ['L','R']){
 const a=m.anchors[s+'_foot_attachment'],b=m.anchors[s+'_ankle'];
 assert.deepEqual(a,b);
 assert(Math.abs(Math.min(...m.segments.find(x=>x.name===s+'_foot').positions.filter((_,i)=>i%3===1)))<1e-8);
 const thumb=m.anchors[s+'_hand_thumb_base'],w=m.anchors[s+'_wrist'];
 assert(s==='R'?thumb[0]<w[0]:thumb[0]>w[0]);
}
for(const a of m.audits){assert.equal(a.boundary,0);assert.equal(a.nonManifold,0);assert.equal(a.orientationErrors,0);assert(a.volume>0);}
assert.throws(()=>normalizeAssemblyDetails({hand:d.foot}));
console.log('STUDIO_A5_ASSEMBLY_PASS',JSON.stringify({parts:m.segments.length,attachments:m.attachments.length,bounds:m.bounds,audits:m.audits}));
